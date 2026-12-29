function calculateCouponDiscount(coupon, subtotalPaise) {
  if (!coupon || subtotalPaise <= 0) return 0;
  if (subtotalPaise < Number(coupon.min_order_paise || 0)) return 0;

  let discount = 0;
  if (coupon.type === 'percent') {
    discount = Math.floor((subtotalPaise * Number(coupon.value)) / 100);
  } else {
    discount = Number(coupon.value);
  }

  if (coupon.max_discount_paise != null) {
    discount = Math.min(discount, Number(coupon.max_discount_paise));
  }
  return Math.max(0, Math.min(discount, subtotalPaise));
}

function calculatePercentReward(eligiblePaise, percent, capPaise) {
  if (eligiblePaise <= 0 || percent <= 0) return 0;
  const raw = Math.floor((eligiblePaise * Number(percent)) / 100);
  return capPaise != null ? Math.min(raw, Number(capPaise)) : raw;
}

function maskContact(user) {
  if (!user) return 'Member';
  if (user.name) {
    const parts = user.name.trim().split(/\s+/);
    return parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];
  }
  if (user.phone) {
    return `${user.phone.slice(0, 4)}****${user.phone.slice(-2)}`;
  }
  if (user.email) {
    const [local, domain] = String(user.email).split('@');
    return `${local.slice(0, 2)}***@${domain}`;
  }
  return 'Member';
}

function computePlanEndDate(startDate, plan) {
  const end = new Date(startDate);
  if (plan.duration_days) {
    end.setUTCDate(end.getUTCDate() + Number(plan.duration_days));
  } else if (plan.duration_months) {
    end.setUTCMonth(end.getUTCMonth() + Number(plan.duration_months));
  }
  return end;
}

module.exports = {
  calculateCouponDiscount,
  calculatePercentReward,
  maskContact,
  computePlanEndDate,
};
