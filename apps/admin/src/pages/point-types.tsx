import { Navigate } from "react-router-dom";

export type PointTypesView = "registry" | "editor";
/** Compatibility entry for saved links. All P/R policies now live in Program Book. */
export function PointTypesPage(_props: { view?: PointTypesView }): JSX.Element {
  return <Navigate to="/credit-policy" replace />;
}
