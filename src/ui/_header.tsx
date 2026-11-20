import { Button } from "@heroui/react";
import { useAuth } from "../utils/auth";

export default function Header({ children }: { children: React.ReactNode }) {
  const { employeeName, signOut } = useAuth();

  return (
    <header className="flex items-center justify-between bg-white p-2 shadow-sm">
      <div>{children}</div>

      <div className="flex items-center gap-3 pr-2">
        <div className="text-right leading-tight">
          <p className="text-sm font-semibold">{employeeName || "Signed in"}</p>
          <p className="text-[11px] text-gray-500">Employee</p>
        </div>

        <Button size="sm" variant="ghost" onPress={signOut}>
          Sign out
        </Button>
      </div>
    </header>
  );
}
