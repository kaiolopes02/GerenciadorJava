import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { currentMonth } from "./format";

interface MonthState {
  month: string;
  setMonth: (month: string) => void;
}

const MonthContext = createContext<MonthState>({ month: currentMonth(), setMonth: () => {} });

export function MonthProvider({ children }: { children: ReactNode }) {
  const [month, setMonth] = useState(currentMonth);
  const value = useMemo(() => ({ month, setMonth }), [month]);
  return <MonthContext.Provider value={value}>{children}</MonthContext.Provider>;
}

export function useMonth(): MonthState {
  return useContext(MonthContext);
}
