export const unit = (item) =>
  Math.round((item.price * (100 - (item.percent || 0))) / 100);
export const total = (items) =>
  items.reduce((sum, p) => sum + unit(p) * p.qty, 0);
export const money = (n) => "$" + (Number(n) / 100).toFixed(2);
