import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CashDoctor — Smart Personal Expense Tracker",
  description:
    "Intelligent personal finance management for Students, Kids, Salaried Employees, Business Owners, Freelancers, and Families.",
  manifest: "/manifest.json",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
