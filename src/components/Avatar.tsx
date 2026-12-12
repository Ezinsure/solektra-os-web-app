const palette = [
  "bg-primary-soft text-primary",
  "bg-teal-soft text-teal-ink",
  "bg-amber-soft text-amber-ink",
  "bg-danger-soft text-danger-ink",
  "bg-line text-ink",
] as const;

const sizes = { sm: "h-6 w-6 text-[10px]", md: "h-8 w-8 text-[12px]", lg: "h-10 w-10 text-[14px]" } as const;

function hash(value: string) {
  let result = 0;
  for (let index = 0; index < value.length; index += 1) result = (result * 31 + value.charCodeAt(index)) >>> 0;
  return result;
}

/** Round initials badge. The color is stable for the same person. */
export function Avatar({ firstName, lastName, id, size = "md" }: { firstName: string; lastName: string; id?: string; size?: keyof typeof sizes }) {
  const initials = `${firstName.slice(0, 1)}${lastName.slice(0, 1)}`.toUpperCase();
  const tone = palette[hash(id ?? `${firstName} ${lastName}`) % palette.length];
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${sizes[size]} ${tone}`}>
      {initials}
    </span>
  );
}
