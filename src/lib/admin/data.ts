import {
  KpiData,
  SalesMonthPoint,
  BestSellerProduct,
  AdminOrder,
  AdminEnquiry,
  ServiceSummary,
  ServiceRequestItem,
  InstitutionItem,
  InventoryItem,
  AdminUserItem,
} from "./types";

export * from "./types";

/**
 * Fetch DB overview data strictly from live MongoDB with zero fallback data inflation.
 */
export async function getAdminDashboardOverview() {
  try {
    const { connectDB } = await import("@/lib/mongodb");
    const { Order } = await import("@/models/Order");
    const { QuoteRequest } = await import("@/models/QuoteRequest");
    const { User } = await import("@/models/User");
    const { ContactMessage } = await import("@/models/ContactMessage");
    const { Product } = await import("@/models/Product");
    const { ServiceRequest } = await import("@/models/ServiceRequest");
    const { Institution } = await import("@/models/Institution");

    await connectDB();

    // Counts and distinct values are computed by MongoDB; only the 50 rows the dashboard shows are fetched
    // (it used to load every user, service request and institution just to count and slice them).
    const NON_CUSTOMER_EMAILS = ["mukesh@rmaxelectro.com", "rmaxadmin@gmail.com", "rmaxmanager@gmail.com"];
    // Orders/quotes are aggregated in MongoDB (totals, last-6-month buckets, per-model demand); only the newest 50 orders are fetched.
    const today = new Date();
    const sixStart = new Date(today.getFullYear(), today.getMonth() - 5, 1);
    const [
      recentOrdersRaw,
      orderStatsAgg,
      quoteDemand,
      quoteOrgs,
      dbUsers,
      liveCustomers,
      userOrgs,
      dbMessages,
      dbProducts,
      serviceCounts,
      dbServiceRequests,
      dbInstitutions,
      institutionNames,
    ] = await Promise.all([
      Order.find().select("reference total createdAt status contact.fullName shippingAddress.organization items.slug items.title items.shortName").sort({ createdAt: -1 }).limit(50).lean(),
      Order.aggregate<{
        totals: { n: number; rev: number }[];
        months: { _id: { y: number; m: number }; orders: number; revenue: number }[];
        demand: { _id: string; n: number }[];
      }>([{
        $facet: {
          totals: [{ $group: { _id: null, n: { $sum: 1 }, rev: { $sum: "$total" } } }],
          months: [
            { $match: { createdAt: { $gte: sixStart } } },
            { $group: { _id: { y: { $year: "$createdAt" }, m: { $month: "$createdAt" } }, orders: { $sum: 1 }, revenue: { $sum: "$total" } } },
          ],
          demand: [
            { $unwind: "$items" },
            { $group: { _id: { o: "$_id", s: "$items.slug" } } }, // one count per order per model
            { $group: { _id: "$_id.s", n: { $sum: 1 } } },
          ],
        },
      }]),
      QuoteRequest.aggregate<{ _id: string; n: number }>([{ $match: { preferredModel: { $nin: [null, ""] } } }, { $group: { _id: "$preferredModel", n: { $sum: 1 } } }]),
      QuoteRequest.distinct("organizationName"),
      User.find().select("name email role department status lastLoginAt createdAt updatedAt").sort({ createdAt: -1 }).limit(50).lean(),
      User.countDocuments({ $or: [{ role: "customer" }, { role: { $exists: false }, email: { $nin: NON_CUSTOMER_EMAILS } }] }),
      User.distinct("organization"),
      ContactMessage.find().sort({ createdAt: -1 }).limit(5).lean(), // only the 5 newest are shown
      Product.find().select("name title slug sku price specs.power specs.weight specs.dailyCapacity image.src stock category sortOrder createdAt updatedAt").sort({ sortOrder: 1 }).lean(),
      ServiceRequest.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
      ServiceRequest.find().sort({ createdAt: -1 }).limit(50).lean(),
      Institution.find().sort({ createdAt: -1 }).limit(50).lean(),
      Institution.distinct("name"),
    ]);

    // 1. Genuine KPI metrics
    // Orders and quotations are kept apart: these figures count real customer orders only.
    const orderStats = orderStatsAgg[0];
    const totalOrdersCount = orderStats?.totals[0]?.n ?? 0;
    const liveRevenue = orderStats?.totals[0]?.rev ?? 0;

    const uniqueInstitutions = new Set(
      [
        ...quoteOrgs.filter(Boolean),
        ...institutionNames.filter(Boolean),
        ...userOrgs.filter(Boolean),
      ].map((s) => String(s).trim().toLowerCase())
    );

    // Month-over-month change (this calendar month vs the previous one); 0 when neither month has data.
    const thisStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const prevStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const pct = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : cur > 0 ? 100 : 0);
    const monthStat = (d: Date) => orderStats?.months.find((x) => x._id.y === d.getFullYear() && x._id.m === d.getMonth() + 1);
    const customerFilter: Record<string, unknown> = { $or: [{ role: "customer" }, { role: { $exists: false }, email: { $nin: NON_CUSTOMER_EMAILS } }] };
    const [curCustomers, prevCustomers, curInst, prevInst] = await Promise.all([
      User.countDocuments({ ...customerFilter, createdAt: { $gte: thisStart } }),
      User.countDocuments({ ...customerFilter, createdAt: { $gte: prevStart, $lt: thisStart } }),
      Institution.countDocuments({ createdAt: { $gte: thisStart } }),
      Institution.countDocuments({ createdAt: { $gte: prevStart, $lt: thisStart } }),
    ]);

    const kpis: KpiData = {
      totalOrders: totalOrdersCount,
      ordersGrowth: pct(monthStat(thisStart)?.orders ?? 0, monthStat(prevStart)?.orders ?? 0),
      totalCustomers: liveCustomers,
      customersGrowth: pct(curCustomers, prevCustomers),
      totalRevenue: liveRevenue,
      revenueGrowth: pct(monthStat(thisStart)?.revenue ?? 0, monthStat(prevStart)?.revenue ?? 0),
      activeInstitutions: uniqueInstitutions.size,
      institutionsGrowth: pct(curInst, prevInst),
    };
    // 2. Genuine Recent Orders & Quotations (newest 50 only; the dashboard table shows 5)
    const RECENT_LIMIT = 50;
    const combinedRecent: AdminOrder[] = [];

    // Map traditional orders
    for (const o of recentOrdersRaw) {
      combinedRecent.push({
        id: String(o._id),
        orderNumber: o.reference || `#${String(o._id).slice(-5).toUpperCase()}`,
        customerName: o.contact?.fullName || "—",
        institution: o.shippingAddress?.organization || "—",
        product: o.items?.[0]?.shortName || o.items?.[0]?.title || "—",
        productSlug: o.items?.[0]?.slug || "",
        amount: o.total || 0,
        status:
          o.status === "delivered"
            ? "Delivered"
            : o.status === "dispatched"
            ? "Shipped"
            : "Processing",
        date: new Date(o.createdAt || Date.now()).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
        createdAt: new Date(o.createdAt || Date.now()).toISOString(),
      });
    }

    combinedRecent.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    combinedRecent.length = Math.min(combinedRecent.length, RECENT_LIMIT);

    // 3. Genuine Sales Overview (6 calendar months)
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const now = new Date();
    const salesOverview: SalesMonthPoint[] = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mIdx = d.getMonth();
      const mLabel = monthNames[mIdx];

      const st = monthStat(d);
      const mOrdersCount = st?.orders ?? 0;
      const mRevenue = st?.revenue ?? 0;

      salesOverview.push({
        month: mLabel,
        orders: mOrdersCount,
        revenue: mRevenue,
      });
    }

    // 4. Genuine Best Selling Products from MongoDB Product collection (Top 5)
    const demandBySlug = new Map<string, number>();
    for (const q of quoteDemand) demandBySlug.set(q._id, (demandBySlug.get(q._id) ?? 0) + q.n);
    for (const o of orderStats?.demand ?? []) demandBySlug.set(o._id, (demandBySlug.get(o._id) ?? 0) + o.n);

    const bestSellers: BestSellerProduct[] = dbProducts
      .map((p) => {
        const ordersCount = demandBySlug.get(p.slug) ?? 0;

        return {
          id: String(p._id),
          slug: p.slug,
          name: p.name,
          title: p.title || p.name,
          price: p.price || 0,
          // Only documented specs; nothing is filled in.
          specs: [p.specs?.power, p.specs?.weight, p.specs?.dailyCapacity].filter((v) => v && v !== "Not specified").join(" • "),
          ordersCount,
          image:
            p.image?.src ||
            `/images/products/list-${p.slug === "pad-vending" ? "basic" : p.slug}.png`,
        };
      })
      .filter((p) => p.ordersCount > 0) // only products customers actually ordered or asked a quote for
      .sort((a, b) => b.ordersCount - a.ordersCount)
      .slice(0, 5);

    // 5. Genuine Recent Enquiries from ContactMessage
    const recentEnquiries: AdminEnquiry[] = dbMessages.slice(0, 5).map((m) => {
      const initials = (m.name || "Client")
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();

      return {
        id: String(m._id),
        customerName: m.name,
        initials: initials || "CL",
        institution: m.enquiryType || "General Enquiry",
        timeAgo: new Date(m.createdAt || Date.now()).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
        }),
        messagePreview: m.message,
        status: m.status === "answered" || m.status === "closed" ? "resolved" : "new",
        date: new Date(m.createdAt || Date.now()).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
        email: m.email,
        phone: m.phone || "—",
        modelInterest: m.model || "General",
      };
    });

    // 6. Genuine Service Summary & Requests
    const countOf = (status: string) => serviceCounts.find((c) => c._id === status)?.n ?? 0;
    const completedCount = countOf("Completed");
    const inProgressCount = countOf("In Progress");
    const scheduledCount = countOf("Scheduled");
    const pendingCount = countOf("Pending");

    const serviceSummary: ServiceSummary = {
      total: serviceCounts.reduce((n, c) => n + c.n, 0),
      completed: completedCount,
      inProgress: inProgressCount,
      scheduled: scheduledCount,
      pending: pendingCount,
    };

    const serviceRequests: ServiceRequestItem[] = dbServiceRequests.slice(0, 50).map((r) => ({
      id: String(r._id),
      ticketId: r.ticketId,
      institution: r.institution,
      location: r.location,
      serviceType: r.serviceType,
      model: r.model,
      status: r.status,
      priority: r.priority,
      scheduledDate: r.scheduledDate,
      technician: r.technician,
    }));

    // 7. Genuine Institutions
    const institutions: InstitutionItem[] = dbInstitutions.slice(0, 50).map((i) => ({
      id: String(i._id),
      name: i.name,
      type: i.type,
      city: i.city,
      state: i.state,
      contactPerson: i.contactPerson,
      email: i.email,
      phone: i.phone,
      unitsInstalled: i.unitsInstalled,
      status: i.status === "Inactive" ? "Inactive" : "Active",
    }));

    // 8. Genuine Inventory from Products
    const inventory: InventoryItem[] = dbProducts.slice(0, 50).map((p) => {
      const stock = typeof p.stock === "number" ? p.stock : 0;
      const reorderPoint = 10;
      return {
        id: String(p._id),
        name: p.title || p.name,
        sku: p.sku || "—",
        category: p.category === "pad-vending" ? "Vending Machines" : "Finished Machines",
        inStock: stock,
        allocated: 0,
        reorderPoint,
        unitCost: p.price,
        status: stock === 0 ? "Out of Stock" : stock <= reorderPoint ? "Low Stock" : "In Stock",
        lastRestocked: new Date(p.updatedAt || p.createdAt || Date.now()).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
      };
    });

    // 9. Genuine Users
    const users: AdminUserItem[] = dbUsers.slice(0, 50).map((u) => ({
      id: String(u._id),
      name: u.name,
      email: u.email,
      role: u.role === "super_admin" || u.role === "admin" ? "Super Admin" : u.role === "manager" ? "Manager" : "Customer",
      department: u.department || "—",
      status: u.status === "inactive" ? "Inactive" : "Active",
      lastActive: new Date(u.lastLoginAt || u.updatedAt || u.createdAt || Date.now()).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    }));

    return {
      kpis,
      salesOverview,
      bestSellers,
      recentOrders: combinedRecent,
      recentEnquiries,
      serviceSummary,
      serviceRequests,
      institutions,
      inventory,
      users,
      isLiveDb: true,
    };
  } catch (err) {
    console.error("[admin-data] Failed to load live overview:", err);
    return {
      kpis: {
        totalOrders: 0,
        ordersGrowth: 0,
        totalCustomers: 0,
        customersGrowth: 0,
        totalRevenue: 0,
        revenueGrowth: 0,
        activeInstitutions: 0,
        institutionsGrowth: 0,
      },
      salesOverview: [],
      bestSellers: [],
      recentOrders: [],
      recentEnquiries: [],
      serviceSummary: { total: 0, completed: 0, inProgress: 0, scheduled: 0, pending: 0 },
      serviceRequests: [],
      institutions: [],
      inventory: [],
      users: [],
      isLiveDb: false,
    };
  }
}
