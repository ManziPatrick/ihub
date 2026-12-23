import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";

export interface OwnerOption {
  id: string;
  username?: string;
  fullName?: string;
  email?: string;
  role?: string;
}

interface OwnerSelectProps {
  value: string;
  options: OwnerOption[];
  onChange: (id: string) => void;
  /** Shown when `value` is not in `options` (e.g. a deleted user). */
  fallbackLabel?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

const labelOf = (o?: OwnerOption) => (o ? o.fullName || o.username || o.email || o.id : "");

/** Searchable owner/instructor picker (type a name, username, email or role to filter). */
export function OwnerSelect({
  value,
  options,
  onChange,
  fallbackLabel,
  disabled,
  placeholder = "Choose an owner...",
  className,
  ariaLabel,
}: OwnerSelectProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === value);
  const text = selected ? labelOf(selected) : fallbackLabel || "";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-border/40 bg-background px-3 text-left text-xs font-medium text-foreground outline-none transition-all focus:ring-2 focus:ring-accent/20 disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          <span className={cn("truncate", !text && "text-muted-foreground")}>{text || placeholder}</span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search name, username, email..." />
          <CommandList>
            <CommandEmpty>No matching user.</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem
                  key={o.id}
                  value={`${o.fullName || ""} ${o.username || ""} ${o.email || ""} ${o.role || ""} ${o.id}`}
                  onSelect={() => {
                    setOpen(false);
                    if (o.id !== value) onChange(o.id);
                  }}
                >
                  <Check className={cn("mr-2 h-4 w-4", o.id === value ? "opacity-100" : "opacity-0")} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{labelOf(o)}</p>
                    <p className="truncate text-[10px] text-muted-foreground">
                      {[o.username && `@${o.username}`, o.role].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
