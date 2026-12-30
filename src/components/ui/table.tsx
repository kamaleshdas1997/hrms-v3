import * as React from "react";

import { cn } from "@/lib/utils";

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className={cn("w-full text-left text-sm", className)} {...props} />
    </div>
  );
}

function TableHead({ columns }: { columns: string[] }) {
  return (
    <thead className="border-b text-muted-foreground">
      <tr>
        {columns.map((c) => (
          <th key={c} scope="col" className="px-4 py-2 font-medium whitespace-nowrap">
            {c}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Row({ className, ...props }: React.ComponentProps<"tr">) {
  return <tr className={cn("border-b last:border-0", className)} {...props} />;
}

function Cell({ className, ...props }: React.ComponentProps<"td">) {
  return <td className={cn("px-4 py-2", className)} {...props} />;
}

export { Table, TableHead, Row, Cell };
