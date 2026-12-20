// @ts-check
/** @typedef {import("./contracts").Catalogue} Catalogue */
/** @typedef {import("./contracts").CartItem} CartItem */
/** @typedef {import("./contracts").Quote} Quote */
const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
/** @param {number} value */
export const money = (value) => currency.format(value);
/** @param {CartItem} row */
export const key = ({ id, variant, window }) =>
  JSON.stringify([id, variant, window]);

/** @param {Catalogue} catalogue @param {CartItem} row */
export function lookup(catalogue, row) {
  const product = catalogue.products.find(({ id }) => id === row.id);
  const variant = product?.variants.find(({ id }) => id === row.variant);
  if (!product || !variant) return null;
  const validWindow =
    product.state === "prebook"
      ? product.windows.includes(row.window)
      : !row.window;
  return {
    product,
    variant,
    available: product.state !== "sold-out" && variant.stock > 0 && validWindow,
  };
}

/** @param {Catalogue} catalogue @param {CartItem[]} source */
export function normalize(catalogue, source) {
  /** @type {CartItem[]} */
  const rows = [];
  for (const row of source) {
    if (!row || !Number.isInteger(row.quantity) || row.quantity <= 0) continue;
    const item = lookup(catalogue, row);
    if (!item?.available) continue;
    const existing = rows.find((current) => key(current) === key(row));
    const booked = rows
      .filter(
        (current) => current.id === row.id && current.variant === row.variant,
      )
      .reduce((sum, current) => sum + current.quantity, 0);
    const quantity = Math.min(row.quantity, item.variant.stock - booked);
    if (quantity < 1) continue;
    if (existing) existing.quantity += quantity;
    else
      rows.push({
        id: row.id,
        variant: row.variant,
        window: row.window,
        quantity,
      });
  }
  return rows;
}

/** @param {Catalogue} catalogue @param {CartItem[]} rows @param {string} coupon @returns {Quote} */
export function quote(catalogue, rows, coupon) {
  const subtotal = rows.reduce(
    (sum, row) =>
      sum + (lookup(catalogue, row)?.variant.price ?? 0) * row.quantity,
    0,
  );
  const percent =
    catalogue.coupons.find(({ code }) => code === coupon)?.percent ?? 0;
  const discount = Math.round((subtotal * percent) / 100);
  const shipping =
    subtotal > 0 && subtotal < catalogue.delivery.freeAt
      ? catalogue.delivery.fee
      : 0;
  return {
    subtotal,
    discount,
    shipping,
    total: subtotal - discount + shipping,
  };
}

/** @param {Catalogue} catalogue @param {string} pin */
export function serviceability(catalogue, pin) {
  if (!/^[1-9]\d{5}$/.test(pin)) return "Enter a valid six-digit PIN.";
  return catalogue.delivery.pins.includes(pin)
    ? ""
    : "This PIN is outside the sample delivery area. Try 400001.";
}
