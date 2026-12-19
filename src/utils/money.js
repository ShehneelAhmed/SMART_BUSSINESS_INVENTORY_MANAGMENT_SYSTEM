function toCents(amount) {
  if (amount === null || amount === undefined || amount === "") {
    return null;
  }
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid monetary amount: ${amount}`);
  }
  return Math.round((num + Number.EPSILON) * 100);
}

function fromCents(cents) {
  if (cents === null || cents === undefined) {
    return null;
  }
  return Math.round(Number(cents)) / 100;
}

module.exports = {
  toCents,
  fromCents,
};
