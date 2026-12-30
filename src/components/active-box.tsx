/** The "Active" checkbox used when editing something that can be switched off. */
export function ActiveBox({ defaultChecked }: { defaultChecked: boolean }) {
  return (
    <label className="flex h-9 items-center gap-2 text-sm">
      <input
        type="checkbox"
        name="isActive"
        defaultChecked={defaultChecked}
        className="size-4 accent-primary"
      />
      Active
    </label>
  );
}
