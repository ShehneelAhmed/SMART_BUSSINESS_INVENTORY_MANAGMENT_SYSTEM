const { getDb } = require("../config/database");

function getBusinessInfo() {
  const db = getDb();
  const row = db.prepare("SELECT * FROM business_settings LIMIT 1").get();
  if (!row) {
    return {
      business_name: "SIBMS Business",
      email: "",
      phone: "",
      address: "",
      currency: "USD",
      timezone: "UTC",
      tax_rate: 0,
      appointment_slot_minutes: 30,
      opening_hours: null,
    };
  }

  let openingHours = row.opening_hours;
  if (typeof openingHours === "string") {
    try {
      openingHours = JSON.parse(openingHours);
    } catch (_e) {
      // keep raw string
    }
  }

  return {
    ...row,
    opening_hours: openingHours,
  };
}

module.exports = {
  getBusinessInfo,
};
