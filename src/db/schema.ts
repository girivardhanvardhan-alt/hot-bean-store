import { relations } from 'drizzle-orm';
import {
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Guest'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const productStock = pgTable('product_stock', {
  productId: text('product_id').primaryKey(),
  stockCount: integer('stock_count').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  status: text('status').notNull(),
  fulfillment: text('fulfillment').notNull(),
  locationName: text('location_name').notNull(),
  pickupSlot: text('pickup_slot'),
  customerFirstName: text('customer_first_name').notNull(),
  paymentMethod: text('payment_method').notNull().default('counter'),
  paymentStatus: text('payment_status').notNull().default('pay_at_counter'),
  paymentProviderOrderId: text('payment_provider_order_id'),
  paymentReference: text('payment_reference'),
  subtotalCents: integer('subtotal_cents').notNull(),
  deliveryFeeCents: integer('delivery_fee_cents').notNull(),
  taxCents: integer('tax_cents').notNull(),
  totalCents: integer('total_cents').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: text('product_id').notNull(),
  productName: text('product_name').notNull(),
  image: text('image').notNull(),
  sizeLabel: text('size_label').notNull(),
  prepLabel: text('prep_label').notNull(),
  addOnLabels: jsonb('add_on_labels').$type<string[]>().notNull(),
  unitPriceCents: integer('unit_price_cents').notNull(),
  quantity: integer('quantity').notNull(),
  lineTotalCents: integer('line_total_cents').notNull(),
});

export const tastings = pgTable('tastings', {
  id: serial('id').primaryKey(),
  confirmationCode: text('confirmation_code').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  guestName: text('guest_name').notNull(),
  guestEmail: text('guest_email').notNull(),
  locationId: text('location_id').notNull(),
  locationName: text('location_name').notNull(),
  date: text('date').notNull(),
  timeSlot: text('time_slot').notNull(),
  partySize: integer('party_size').notNull(),
  sessionType: text('session_type').notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subscribers = pgTable('subscribers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  orders: many(orders),
  tastings: many(tastings),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
}));

export const tastingsRelations = relations(tastings, ({ one }) => ({
  guest: one(users, {
    fields: [tastings.userId],
    references: [users.id],
  }),
}));
