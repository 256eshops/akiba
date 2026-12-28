// Missing or unrecognized settings require review. Only trusted SQL column
// names or parameter placeholders may be passed to sellerAllowedSql.
export const verificationOptionalSql =
  "EXISTS (SELECT 1 FROM ak_runtime WHERE name='seller-verification' AND setting='optional')";

export const vendorHoldSql = (member) =>
  `EXISTS (SELECT 1 FROM ak_runtime WHERE name='hold:vendors:'||${member})`;

export function sellerAllowedSql(member, phone) {
  const approved = `EXISTS (SELECT 1 FROM ak_vendor_applications v WHERE v.member=${member} AND v.state='approved'${phone ? " AND v.wallet_phone=" + phone : ""})`;
  return `(NOT ${vendorHoldSql(member)} AND (${approved} OR (${verificationOptionalSql}
    AND NOT EXISTS (SELECT 1 FROM ak_vendor_applications v WHERE v.member=${member} AND v.state='suspended'))))`;
}

export const sellerWalletSql = `w.suspended=0 AND ${sellerAllowedSql("w.member", "w.phone")}`;
