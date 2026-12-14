import { ChevronDown, Search } from "lucide-react";
import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { Avatar } from "../../components/Avatar";
import { Popover } from "../../components/Popover";
import { fullName, type Person } from "../../lib/engineering";

interface AssigneePickerProps {
  people: Person[];
  value: Person | null;
  onChange: (person: Person | null) => void;
  /** Accessible name, for example "Assignee for ENG-12". */
  label: string;
  /** When false the current assignee is shown but cannot be changed. */
  editable?: boolean;
  loading?: boolean;
}

function PersonLine({ person }: { person: Person | null }) {
  return person ? (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar firstName={person.firstName} lastName={person.lastName} id={person.id} size="sm" />
      <span className="truncate">{fullName(person)}</span>
    </span>
  ) : (
    <span className="text-neutral">Unassigned</span>
  );
}

function PickerList({ people, value, onPick, listLabel, loading }: { people: Person[]; value: Person | null; onPick: (person: Person | null) => void; listLabel: string; loading: boolean }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const options = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matches = people.filter((person) => fullName(person).toLowerCase().includes(needle));
    return needle === "" ? [null, ...matches] : matches;
  }, [people, query]);
  const current = Math.min(active, Math.max(0, options.length - 1));

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive(Math.min(current + 1, options.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(Math.max(current - 1, 0));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActive(Math.max(0, options.length - 1));
    } else if (event.key === "Enter" && options.length > 0) {
      event.preventDefault();
      onPick(options[current]);
    }
  }

  return (
    <div className="w-64">
      <label className="flex items-center gap-2 border-b border-line px-2 pb-2">
        <Search size={14} aria-hidden="true" className="shrink-0 text-neutral" />
        <span className="sr-only">Search people</span>
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={options.length > 0 ? `${listId}-${current}` : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search people"
          className="w-full bg-transparent py-1 text-[13px] outline-none placeholder:text-neutral"
        />
      </label>
      <ul id={listId} role="listbox" aria-label={listLabel} className="max-h-60 overflow-auto pt-1">
        {options.map((person, index) => {
          const selected = (person?.id ?? null) === (value?.id ?? null);
          return (
            <li
              key={person?.id ?? "none"}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={selected}
              onMouseEnter={() => setActive(index)}
              onClick={() => onPick(person)}
              className={`flex cursor-pointer items-center justify-between gap-2 px-2 py-1.5 text-[13px] ${index === current ? "bg-cloud" : ""} ${selected ? "font-medium text-primary" : ""}`}
            >
              <PersonLine person={person} />
              {selected ? <span className="sr-only">Selected</span> : null}
            </li>
          );
        })}
        {options.length === 0 ? (
          <li role="presentation" className="px-2 py-2 text-[13px] text-neutral">
            {loading ? "Loading people" : "No one matches."}
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/** Choose who a ticket is assigned to, with search and keyboard navigation. */
export function AssigneePicker({ people, value, onChange, label, editable = true, loading = false }: AssigneePickerProps) {
  if (!editable) {
    return (
      <span className="inline-flex min-h-8 items-center text-[13px]">
        <PersonLine person={value} />
      </span>
    );
  }
  return (
    <Popover
      label={label}
      align="right"
      renderTrigger={(props, open) => (
        <button
          type="button"
          {...props}
          aria-label={`${label}: ${value ? fullName(value) : "Unassigned"}`}
          className={`inline-flex min-h-8 max-w-full items-center gap-2 rounded-control border px-2 py-1 text-[13px] hover:bg-cloud ${open ? "border-primary bg-cloud" : "border-transparent"}`}
        >
          <PersonLine person={value} />
          <ChevronDown size={14} aria-hidden="true" className="shrink-0 text-neutral" />
        </button>
      )}
    >
      {(close) => (
        <PickerList
          people={people}
          value={value}
          listLabel={`People for ${label}`}
          loading={loading}
          onPick={(person) => {
            close();
            if ((person?.id ?? null) !== (value?.id ?? null)) onChange(person);
          }}
        />
      )}
    </Popover>
  );
}
