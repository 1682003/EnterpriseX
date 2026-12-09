const transactions = [
  { id: "PO-2026-1042", name: "Office Equipment Supply", type: "Purchase Order", amount: "₹2,45,000", status: "Pending", date: "09 Dec 2026" },
  { id: "INV-2026-0831", name: "Corporate Software License", type: "Sales Invoice", amount: "₹1,80,000", status: "Paid", date: "09 Dec 2026" },
  { id: "GRN-2026-0318", name: "Raw Material Receipt", type: "Goods Receipt", amount: "₹92,500", status: "Completed", date: "08 Dec 2026" },
  { id: "PAY-2026-0214", name: "Vendor Payment", type: "Payment", amount: "₹65,000", status: "Processing", date: "08 Dec 2026" }
];

const statusStyles: Record<string, string> = {
  Pending: "bg-amber-50 text-amber-700",
  Paid: "bg-emerald-50 text-emerald-700",
  Completed: "bg-blue-50 text-blue-700",
  Processing: "bg-violet-50 text-violet-700"
};

export function RecentTransactions() {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-sm font-semibold text-slate-900">Recent Transactions</h2>
        <p className="mt-1 text-xs text-slate-400">Sample ERP activity</p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[650px] text-left">
          <thead className="bg-slate-50 text-[11px] uppercase text-slate-400">
            <tr>
              <th className="px-5 py-3">Reference</th>
              <th className="px-5 py-3">Description</th>
              <th className="px-5 py-3">Amount</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {transactions.map(transaction => (
              <tr key={transaction.id} className="hover:bg-slate-50">
                <td className="px-5 py-4 text-xs font-semibold text-indigo-600">{transaction.id}</td>
                <td className="px-5 py-4">
                  <p className="text-xs font-medium text-slate-800">{transaction.name}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{transaction.type}</p>
                </td>
                <td className="px-5 py-4 text-xs font-semibold">{transaction.amount}</td>
                <td className="px-5 py-4">
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusStyles[transaction.status]}`}>
                    {transaction.status}
                  </span>
                </td>
                <td className="px-5 py-4 text-xs text-slate-500">{transaction.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
