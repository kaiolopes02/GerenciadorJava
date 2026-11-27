export function Skeleton({ width, height }: { width?: string; height?: string }) {
  return <span className="skeleton" style={{ width: width ?? "100%", height: height ?? "1rem" }} />;
}

export function CardSkeleton() {
  return (
    <div className="card" aria-busy="true">
      <Skeleton width="40%" height="0.8rem" />
      <div style={{ height: 8 }} />
      <Skeleton width="70%" height="1.6rem" />
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="list" aria-busy="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div className="row" key={index}>
          <Skeleton width="55%" height="0.9rem" />
          <Skeleton width="20%" height="0.9rem" />
        </div>
      ))}
    </div>
  );
}
