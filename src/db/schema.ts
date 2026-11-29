import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["CUSTOMER", "ADMIN"]);
export const unitStatusEnum = pgEnum("unit_status", ["ACTIVE", "MAINTENANCE"]);
export const promotionTypeEnum = pgEnum("promotion_type", [
  "SPECIAL_OFFER",
  "PROMO_CODE",
]);
export const discountTypeEnum = pgEnum("discount_type", [
  "FIXED",
  "PERCENTAGE",
]);
export const promoScopeEnum = pgEnum("promo_scope", [
  "BOOKING",
  "FOOD",
  "BOTH",
]);
export const promoVerificationEnum = pgEnum("promo_verification_status", [
  "NONE",
  "AUTO_APPLIED",
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
]);
export const paymentMethodEnum = pgEnum("payment_method", [
  "QRIS_STATIC",
  "PAY_AT_COUNTER",
]);
export const paymentStatusEnum = pgEnum("payment_status", [
  "UNPAID",
  "WAITING_VERIFICATION",
  "PAID",
  "REJECTED",
  "REFUNDED",
]);
export const bookingStatusEnum = pgEnum("booking_status", [
  "PENDING",
  "CONFIRMED",
  "CHECKED_IN",
  "COMPLETED",
  "CANCELLED",
]);
export const menuCategoryEnum = pgEnum("menu_category", [
  "MAKANAN",
  "MINUMAN",
  "SNACK",
  "PAKET",
]);
export const foodOrderStatusEnum = pgEnum("food_order_status", [
  "PENDING",
  "PREPARING",
  "DELIVERED",
  "CANCELLED",
]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull().unique(),
    name: text("name").notNull(),
    phone: text("phone"),
    image: text("image"),
    role: userRoleEnum("role").default("CUSTOMER").notNull(),
    passwordHash: text("password_hash"),
    googleId: text("google_id").unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("users_role_idx").on(table.role)]
);

export const branches = pgTable("branches", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  address: text("address").notNull(),
  phone: text("phone").notNull(),
  mapsUrl: text("maps_url"),
  instagramHandle: text("instagram_handle").default("@fast_gaming.mlg").notNull(),
  tiktokHandle: text("tiktok_handle").default("@fast_gaming.mlg").notNull(),
  openHour: integer("open_hour").default(10).notNull(),
  closeHour: integer("close_hour").default(23).notNull(),
  minBookingHours: integer("min_booking_hours").default(1).notNull(),
  bookingRules: text("booking_rules").notNull(),
  logoUrl: text("logo_url")
    .default("/images/fast-gaming-logo.jpg")
    .notNull(),
  ogImageUrl: text("og_image_url")
    .default("/images/og-fast-gaming.jpg")
    .notNull(),
  qrisImageUrl: text("qris_image_url")
    .default("/images/qris-fast-gaming.svg")
    .notNull(),
  qrisMerchantName: text("qris_merchant_name")
    .default("FAST GAMING MALANG")
    .notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const roomCategories = pgTable(
  "room_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .references(() => branches.id, { onDelete: "cascade" })
      .notNull(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    consoleType: text("console_type").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("room_categories_branch_slug_uidx").on(
      table.branchId,
      table.slug
    ),
  ]
);

export const roomModes = pgTable(
  "room_modes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    categoryId: uuid("category_id")
      .references(() => roomCategories.id, { onDelete: "cascade" })
      .notNull(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    pricePerHour: integer("price_per_hour").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("room_modes_category_slug_uidx").on(
      table.categoryId,
      table.slug
    ),
  ]
);

export const units = pgTable(
  "units",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .references(() => branches.id, { onDelete: "cascade" })
      .notNull(),
    categoryId: uuid("category_id")
      .references(() => roomCategories.id, { onDelete: "cascade" })
      .notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    isSmoking: boolean("is_smoking").default(false).notNull(),
    status: unitStatusEnum("status").default("ACTIVE").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("units_branch_code_uidx").on(table.branchId, table.code),
    index("units_category_status_idx").on(table.categoryId, table.status),
  ]
);

export const slotHolds = pgTable(
  "slot_holds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .references(() => branches.id, { onDelete: "cascade" })
      .notNull(),
    categoryId: uuid("category_id")
      .references(() => roomCategories.id, { onDelete: "cascade" })
      .notNull(),
    unitId: uuid("unit_id")
      .references(() => units.id, { onDelete: "cascade" })
      .notNull(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    holdToken: text("hold_token").notNull(),
    bookingDate: text("booking_date").notNull(),
    startHour: integer("start_hour").notNull(),
    endHour: integer("end_hour").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("slot_holds_lookup_idx").on(
      table.branchId,
      table.bookingDate,
      table.expiresAt
    ),
    index("slot_holds_token_idx").on(table.holdToken),
  ]
);

export const promotions = pgTable(
  "promotions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: promotionTypeEnum("type").notNull(),
    code: text("code").unique(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    discountType: discountTypeEnum("discount_type").notNull(),
    discountValue: integer("discount_value").notNull(),
    maxDiscountAmount: integer("max_discount_amount"),
    applicableTo: promoScopeEnum("applicable_to").default("BOOKING").notNull(),
    minPurchaseAmount: integer("min_purchase_amount").default(0).notNull(),
    minDurationHours: integer("min_duration_hours").default(0).notNull(),
    applicableCategoryIds: jsonb("applicable_category_ids")
      .$type<string[]>()
      .default([])
      .notNull(),
    requirements: jsonb("requirements")
      .$type<string[]>()
      .default([])
      .notNull(),
    requiresProofUpload: boolean("requires_proof_upload")
      .default(false)
      .notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    usageLimit: integer("usage_limit"),
    usageCount: integer("usage_count").default(0).notNull(),
    perUserLimit: integer("per_user_limit"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("promotions_active_dates_idx").on(
      table.isActive,
      table.startsAt,
      table.endsAt
    ),
  ]
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bookingCode: text("booking_code").notNull().unique(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    branchId: uuid("branch_id")
      .references(() => branches.id, { onDelete: "restrict" })
      .notNull(),
    categoryId: uuid("category_id")
      .references(() => roomCategories.id, { onDelete: "restrict" })
      .notNull(),
    modeId: uuid("mode_id")
      .references(() => roomModes.id, { onDelete: "restrict" })
      .notNull(),
    unitId: uuid("unit_id")
      .references(() => units.id, { onDelete: "restrict" })
      .notNull(),
    bookingDate: text("booking_date").notNull(),
    startHour: integer("start_hour").notNull(),
    endHour: integer("end_hour").notNull(),
    durationHours: integer("duration_hours").notNull(),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    pricePerHour: integer("price_per_hour").notNull(),
    subtotalAmount: integer("subtotal_amount").notNull(),
    discountAmount: integer("discount_amount").default(0).notNull(),
    totalAmount: integer("total_amount").notNull(),
    promotionId: uuid("promotion_id").references(() => promotions.id, {
      onDelete: "set null",
    }),
    promoCodeSnapshot: text("promo_code_snapshot"),
    promoTitleSnapshot: text("promo_title_snapshot"),
    promoProofUrls: jsonb("promo_proof_urls")
      .$type<string[]>()
      .default([])
      .notNull(),
    promoVerificationStatus: promoVerificationEnum("promo_verification_status")
      .default("NONE")
      .notNull(),
    paymentMethod: paymentMethodEnum("payment_method").notNull(),
    paymentStatus: paymentStatusEnum("payment_status")
      .default("UNPAID")
      .notNull(),
    paymentProofUrl: text("payment_proof_url"),
    bookingStatus: bookingStatusEnum("booking_status")
      .default("PENDING")
      .notNull(),
    isWalkIn: boolean("is_walk_in").default(false).notNull(),
    notes: text("notes"),
    adminNote: text("admin_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("bookings_branch_date_idx").on(
      table.branchId,
      table.bookingDate,
      table.bookingStatus
    ),
    index("bookings_user_idx").on(table.userId, table.createdAt),
    index("bookings_unit_date_idx").on(table.unitId, table.bookingDate),
  ]
);

export const promoBanners = pgTable("promo_banners", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  subtitle: text("subtitle").notNull(),
  badgeText: text("badge_text").notNull(),
  imageUrl: text("image_url").notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const menuItems = pgTable(
  "menu_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    branchId: uuid("branch_id")
      .references(() => branches.id, { onDelete: "cascade" })
      .notNull(),
    name: text("name").notNull(),
    category: menuCategoryEnum("category").notNull(),
    description: text("description").notNull(),
    price: integer("price").notNull(),
    imageUrl: text("image_url").notNull(),
    isAvailable: boolean("is_available").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("menu_items_branch_cat_idx").on(table.branchId, table.category)]
);

export const foodOrders = pgTable(
  "food_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderCode: text("order_code").notNull().unique(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    branchId: uuid("branch_id")
      .references(() => branches.id, { onDelete: "restrict" })
      .notNull(),
    bookingId: uuid("booking_id").references(() => bookings.id, {
      onDelete: "set null",
    }),
    roomLabel: text("room_label").notNull(),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    subtotalAmount: integer("subtotal_amount").notNull(),
    discountAmount: integer("discount_amount").default(0).notNull(),
    totalAmount: integer("total_amount").notNull(),
    promotionId: uuid("promotion_id").references(() => promotions.id, {
      onDelete: "set null",
    }),
    promoCodeSnapshot: text("promo_code_snapshot"),
    promoTitleSnapshot: text("promo_title_snapshot"),
    promoProofUrls: jsonb("promo_proof_urls")
      .$type<string[]>()
      .default([])
      .notNull(),
    promoVerificationStatus: promoVerificationEnum("promo_verification_status")
      .default("NONE")
      .notNull(),
    paymentMethod: paymentMethodEnum("payment_method").notNull(),
    paymentStatus: paymentStatusEnum("payment_status")
      .default("UNPAID")
      .notNull(),
    paymentProofUrl: text("payment_proof_url"),
    orderStatus: foodOrderStatusEnum("order_status")
      .default("PENDING")
      .notNull(),
    notes: text("notes"),
    adminNote: text("admin_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("food_orders_user_idx").on(table.userId, table.createdAt)]
);

export const foodOrderItems = pgTable(
  "food_order_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    foodOrderId: uuid("food_order_id")
      .references(() => foodOrders.id, { onDelete: "cascade" })
      .notNull(),
    menuItemId: uuid("menu_item_id").references(() => menuItems.id, {
      onDelete: "set null",
    }),
    itemName: text("item_name").notNull(),
    unitPrice: integer("unit_price").notNull(),
    quantity: integer("quantity").notNull(),
    subtotal: integer("subtotal").notNull(),
  },
  (table) => [index("food_order_items_order_idx").on(table.foodOrderId)]
);

export const uploadedAssets = pgTable("uploaded_assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  cloudinaryPublicId: text("cloudinary_public_id"),
  secureUrl: text("secure_url"),
  resourceType: text("resource_type").default("image").notNull(),
  dataBase64: text("data_base64"),
  purpose: text("purpose").default("GENERAL").notNull(),
  uploadedByUserId: uuid("uploaded_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type UserRecord = typeof users.$inferSelect;
export type BranchRecord = typeof branches.$inferSelect;
export type RoomCategoryRecord = typeof roomCategories.$inferSelect;
export type RoomModeRecord = typeof roomModes.$inferSelect;
export type UnitRecord = typeof units.$inferSelect;
export type PromotionRecord = typeof promotions.$inferSelect;
export type BookingRecord = typeof bookings.$inferSelect;
export type PromoBannerRecord = typeof promoBanners.$inferSelect;
export type MenuItemRecord = typeof menuItems.$inferSelect;
export type FoodOrderRecord = typeof foodOrders.$inferSelect;
