import { TransactionsTable } from "@/components/transactions/transactions-table";

export default function TransactionsPage() {
  return (
    <div className="flex min-h-[calc(100vh-80px)] w-full flex-col bg-[#09090b] font-sans">
      <div className="flex-1 px-0 py-3 md:px-0 md:py-6 hide-scrollbar">
        <TransactionsTable />
      </div>
    </div>
  );
}
