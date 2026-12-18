/* Computation only: no network requests, database access, storage, or background sync. */
function amount(id) {
  const value = document.getElementById(id).value.trim();
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(value))
    throw new Error(
      "Enter nonnegative rupee amounts with up to two decimal places.",
    );
  const [whole, part = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(part.padEnd(2, "0"));
}
function money(n) {
  const a = n < 0n ? -n : n;
  return (
    (n < 0n ? "−" : "") +
    "₹" +
    (a / 100n).toLocaleString("en-IN") +
    "." +
    (a % 100n).toString().padStart(2, "0")
  );
}
document.getElementById("calculator").addEventListener("submit", (e) => {
  e.preventDefault();
  const out = document.getElementById("result");
  try {
    const sales = amount("sales"),
      cost = amount("cost"),
      profit = sales - cost;
    let margin = "Not defined for zero sales";
    if (sales > 0n) {
      const value =
        ((profit < 0n ? -profit : profit) * 1000n + sales / 2n) / sales;
      margin =
        (profit < 0n ? "−" : "") +
        (value / 10n).toString() +
        "." +
        (value % 10n).toString() +
        "%";
    }
    out.textContent =
      "Gross profit: " +
      money(profit) +
      " · Gross margin: " +
      margin +
      "\nNet sales − COGS. Margin = gross profit ÷ positive net sales × 100.";
  } catch (err) {
    out.textContent = err.message;
  }
});
function connected() {
  document.getElementById("connection").textContent = navigator.onLine
    ? "Browser online"
    : "Offline";
  document.getElementById("reconnect").textContent = navigator.onLine
    ? "Open Nexora →"
    : "Check connection →";
}
window.addEventListener("online", connected);
window.addEventListener("offline", connected);
connected();
