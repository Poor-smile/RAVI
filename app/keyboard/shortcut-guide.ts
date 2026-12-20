import type {
  CommandEnvironment,
  KeyBinding,
} from "./command-registry";

export type ShortcutGuideKey = {
  binding: KeyBinding;
  label?: string;
};

export type ShortcutGuideItem = {
  id: string;
  title: string;
  description: string;
  context?: string;
  keys: ShortcutGuideKey[];
};

export type ShortcutGuideSection = {
  id: string;
  title: string;
  items: ShortcutGuideItem[];
};

const key = (binding: KeyBinding, label?: string): ShortcutGuideKey => ({
  binding,
  label,
});

export const SHORTCUT_GUIDE_SECTIONS: ShortcutGuideSection[] = [
  {
    id: "blocks",
    title: "نوشتن و فهرست‌ها",
    items: [
      {
        id: "block-enter",
        title: "ادامهٔ نوشتن داخل ساختار فعلی",
        description:
          "در متن خط تازه می‌سازد؛ در فهرست یک آیتم هم‌سطح اضافه می‌کند.",
        context: "داخل ویرایشگر",
        keys: [key({ code: "Enter" })],
      },
      {
        id: "list-soft-break",
        title: "ساخت خط تازه داخل آیتم",
        description:
          "بدون ساخت آیتم جدید، یک خط دیگر به متن همان آیتم لیست اضافه می‌کند.",
        context: "داخل آیتم فهرست",
        keys: [key({ code: "Enter", shift: true })],
      },
      {
        id: "list-indent",
        title: "تغییر سطح آیتم و زیرمجموعه‌ها",
        description:
          "Tab آیتم را زیر آیتم هم‌سطح قبلی می‌برد و Shift+Tab آن را یک سطح بیرون می‌آورد.",
        context: "داخل آیتم فهرست",
        keys: [
          key({ code: "Tab" }),
          key({ code: "Tab", shift: true }),
        ],
      },
    ],
  },
  {
    id: "block-menu",
    title: "منوی / و انتخاب نوع",
    items: [
      {
        id: "slash-open",
        title: "بازکردن منوی درج",
        description:
          "با ادامهٔ تایپ، جست‌وجوی فارسی یا انگلیسی داخل همان منو انجام می‌شود.",
        context: "ابتدای هر خط خالی",
        keys: [key({ code: "Slash" }, "/")],
      },
      {
        id: "slash-move",
        title: "حرکت میان گزینه‌ها",
        description: "فلش‌ها یک ردیف و Home/End ابتدا یا انتهای فهرست را انتخاب می‌کنند.",
        context: "وقتی منوی / باز است",
        keys: [
          key({ code: "ArrowUp" }, "↑"),
          key({ code: "ArrowDown" }, "↓"),
          key({ code: "Home" }),
          key({ code: "End" }),
        ],
      },
      {
        id: "slash-accept-dismiss",
        title: "انتخاب یا بستن منو",
        description:
          "Enter گزینه را درج می‌کند؛ Escape منو را می‌بندد و نوشتن را ادامه می‌دهید.",
        context: "وقتی منوی / باز است",
        keys: [key({ code: "Enter" }), key({ code: "Escape" })],
      },
    ],
  },
  {
    id: "selection",
    title: "قالب‌بندی Selection",
    items: [
      {
        id: "selection-toolbar-focus",
        title: "ورود به نوار ابزار انتخاب",
        description:
          "انتخاب متن حفظ می‌شود؛ فلش چپ و راست و Home/End میان اعمال حرکت می‌کنند.",
        context: "پس از انتخاب متن",
        keys: [key({ code: "F10", alt: true })],
      },
      {
        id: "selection-format",
        title: "قالب‌بندی مستقیم",
        description: "پررنگ، مورب، زیرخط و Inline Code را روی متن انتخاب‌شده اعمال می‌کند.",
        context: "پس از انتخاب متن",
        keys: [
          key({ code: "KeyB", primary: true }),
          key({ code: "KeyI", primary: true }),
          key({ code: "KeyU", primary: true }),
          key({ code: "Backquote", ctrl: true }),
        ],
      },
      {
        id: "selection-link",
        title: "ساخت پیوند",
        description:
          "همین کلید بدون انتخاب متن، مرکز فرمان راوی را باز می‌کند.",
        context: "Ctrl/Cmd+K وابسته به Context",
        keys: [key({ code: "KeyK", primary: true })],
      },
      {
        id: "selection-toolbar-action",
        title: "اجرای عمل یا بازگشت به متن",
        description:
          "Enter یا Space عمل فعال را اجرا می‌کند؛ Escape با حفظ Selection به ویرایشگر برمی‌گردد.",
        context: "وقتی نوار ابزار فعال است",
        keys: [
          key({ code: "Enter" }),
          key({ code: "Space" }),
          key({ code: "Escape" }),
        ],
      },
    ],
  },
];

export function shortcutPlatformLabel(environment: CommandEnvironment) {
  return environment.platform === "mac" ? "macOS" : "Windows / Linux";
}

export function shortcutPrimaryLabel(environment: CommandEnvironment) {
  return environment.platform === "mac" ? "Cmd" : "Ctrl";
}
