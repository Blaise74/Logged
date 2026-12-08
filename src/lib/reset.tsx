import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

const Ctx = createContext<() => void>(() => {});

/** Remounts everything inside it, so every screen and store reloads from the (now empty) database. */
export function ResetBoundary({ children }: { children: ReactNode }) {
  const [n, setN] = useState(0);
  const reset = useCallback(() => setN((x) => x + 1), []);
  return <Ctx.Provider value={reset}><Fragmentish key={n}>{children}</Fragmentish></Ctx.Provider>;
}
function Fragmentish({ children }: { children: ReactNode }) { return <>{children}</>; }

export const useResetApp = () => useContext(Ctx);
