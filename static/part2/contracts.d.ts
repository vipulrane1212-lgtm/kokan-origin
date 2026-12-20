export type Availability = "in-stock" | "prebook" | "sold-out";
export type OrderStatus =
  "Order received" | "Processing" | "Packed" | "Shipped" | "Delivered";
export type Inventory = { stock: number };
export type DeliveryWindow = string;
export interface Category {
  id: string;
  name: string;
  nav: string;
  image: string;
  alt: string;
  description: string;
}
export interface Variant extends Inventory {
  id: string;
  label: string;
  weight: string;
  price: number;
}
export interface Product {
  seasonal?: boolean;
  id: string;
  category: string;
  name: string;
  description: string;
  origin: string;
  grade: string;
  state: Availability;
  images: string[];
  variants: Variant[];
  windows: DeliveryWindow[];
  details: [string, string][];
}
export interface CartItem {
  id: string;
  variant: string;
  window: DeliveryWindow;
  quantity: number;
}
export interface Coupon {
  code: string;
  percent: number;
}
export interface PincodeServiceability {
  pins: string[];
  fee: number;
  freeAt: number;
}
export interface Banner {
  state: Availability;
  window: string;
  message: string;
}
export interface Order {
  id: string;
  count: number;
  total: number;
  status: OrderStatus;
}
export interface Catalogue {
  categories: Category[];
  products: Product[];
  banner: Banner;
  coupons: Coupon[];
  delivery: PincodeServiceability;
  view: string;
  slug: string;
}
export interface Quote {
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
}
