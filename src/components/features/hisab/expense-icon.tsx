import { House, Package, Users, Wifi, Wrench, Zap } from "lucide-react";
import type { ExpenseCategory } from "@/lib/data/money";

export const EXPENSE_ICONS: Record<ExpenseCategory, typeof House> = {
  rent: House,
  electricity: Zap,
  salary: Users,
  internet: Wifi,
  maintenance: Wrench,
  other: Package,
};
