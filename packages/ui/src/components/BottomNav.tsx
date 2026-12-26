import { cx, FOCUS } from "./cx";
import { NavGlyph, type NavIcon } from "./NavGlyph";

export interface NavItem<T extends string> {
  key: T;
  label: string;
  icon: NavIcon;
  /** Son belgisi (masalan, oʻqilmagan xabar) */
  badge?: number;
}

/**
 * Suzuvchi pastki menyu: chetdan ajralgan yumaloq karta, 3–5 tab. Tanlangan boʻlim yumshoq fonda, belgisi toʻldirilgan.
 * Yoʻnaltirishni ilova oʻzi qiladi (`onChange`): paket router'ga bogʻlanmagan. Joyi — `BottomDock`.
 */
export function BottomNav<T extends string>({
  items,
  active,
  onChange,
  label = "Asosiy menyu",
}: {
  items: readonly NavItem<T>[];
  active: T;
  onChange: (key: T) => void;
  label?: string;
}) {
  return (
    <nav aria-label={label} className="flex h-[var(--tabbar-box)] rounded-[24px] bg-ds-paper px-1.5 pb-[9px] pt-2 font-ds [box-shadow:var(--tabbar-shadow)]">
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          aria-current={it.key === active ? "page" : undefined}
          onClick={() => onChange(it.key)}
          // Yozuvi uzun boʻlim qisilmaydi (min-w-max), qolgan joy teng boʻlinadi
          className={cx(
            "group flex min-w-max flex-1 flex-col items-center justify-between whitespace-nowrap rounded-[16px] text-[length:clamp(11px,3.3vw,12.5px)] font-medium leading-[1.3] text-ds-ink2 aria-[current=page]:font-bold aria-[current=page]:text-ds-brand-ink",
            FOCUS,
          )}
        >
          <span className="relative grid h-8 w-[clamp(44px,15vw,58px)] place-items-center rounded-[16px] group-aria-[current=page]:bg-ds-brand-ink/[0.14]">
            <NavGlyph name={it.icon} />
            {it.badge ? <NavBadge count={it.badge} /> : null}
          </span>
          {it.label}
        </button>
      ))}
    </nav>
  );
}

/** Son belgisi belgining yuqori oʻng burchagida: «99+» ham belgining oʻzini yopmaydi */
const NavBadge = ({ count }: { count: number }) => (
  <span className="absolute -top-[5px] left-[calc(50%+7px)] grid h-4 min-w-4 place-items-center rounded-full bg-ds-pen-fill px-1 text-[10.5px] font-bold leading-none text-white shadow-[0_0_0_1.5px_rgb(var(--ds-paper))]">
    {count > 99 ? "99+" : count}
  </span>
);

/**
 * Menyuning ekrandagi joyi: pastdan `--tabbar-gap` yuqorida (tailwind-preset.ts). Klaviatura ochiq paytda yashirinadi
 * (`useKeyboardFlag`): iPhone'da klaviatura ustida osilib turmasin, Android'da toraygan ekranni egallamasin.
 */
export function BottomDock<T extends string>(props: Parameters<typeof BottomNav<T>>[0] & { className?: string }) {
  const { className, ...nav } = props;
  return (
    <div className={cx("fixed inset-x-3 bottom-[var(--tabbar-gap)] z-30 mx-auto max-w-xl [[data-keyboard]_&]:hidden", className)}>
      <BottomNav {...nav} />
    </div>
  );
}
