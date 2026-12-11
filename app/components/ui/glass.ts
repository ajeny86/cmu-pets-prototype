/* Computer (≥ 1280 px): the site's glass buttons. The secondary is white glass (DESK_GLASS_SECONDARY in desktop.tsx);
   the main navy action and the green one take the same glass — a see-through gradient in their own colour, a light
   rim on top and a soft shadow of that colour. Disabled: the design system's flat grey. */

const DISABLED =
  "xl:disabled:opacity-100 xl:disabled:border-transparent! xl:disabled:bg-none! xl:disabled:bg-[#f2f0f6]! xl:disabled:text-[#81799b]! xl:disabled:shadow-none! xl:aria-disabled:border-transparent! xl:aria-disabled:bg-none! xl:aria-disabled:bg-[#f2f0f6]! xl:aria-disabled:text-[#81799b]! xl:aria-disabled:shadow-none!"

/** The main action: navy glass (#10288b) */
export const GLASS_PRIMARY = `xl:border xl:border-[rgb(255_255_255/0.28)] xl:bg-[linear-gradient(180deg,rgb(58_84_184/0.9),rgb(16_40_139/0.96))] xl:text-white xl:shadow-[0_4px_12px_rgb(16_40_139/0.22),inset_0_1px_0_rgb(255_255_255/0.32)] xl:backdrop-blur-[12px] xl:transition-[box-shadow,background-image] xl:hover:bg-[linear-gradient(180deg,rgb(78_106_208/0.92),rgb(32_59_156/0.97))] xl:hover:shadow-[0_6px_16px_rgb(16_40_139/0.28),inset_0_1px_0_rgb(255_255_255/0.38)] xl:active:bg-[linear-gradient(180deg,rgb(34_58_154/0.95),rgb(11_29_102/0.98))] xl:focus-visible:outline-2 xl:focus-visible:outline-offset-2 xl:focus-visible:outline-[#765f9a] ${DISABLED}`

/** The green action (Search for my pet…): green glass (#178244) */
export const GLASS_GREEN = `xl:border xl:border-[rgb(255_255_255/0.3)] xl:bg-[linear-gradient(180deg,rgb(56_168_104/0.9),rgb(23_130_68/0.96))] xl:text-white xl:shadow-[0_4px_12px_rgb(23_130_68/0.22),inset_0_1px_0_rgb(255_255_255/0.32)] xl:backdrop-blur-[12px] xl:transition-[box-shadow,background-image] xl:hover:bg-[linear-gradient(180deg,rgb(72_186_120/0.92),rgb(30_146_80/0.97))] xl:hover:shadow-[0_6px_16px_rgb(23_130_68/0.28),inset_0_1px_0_rgb(255_255_255/0.38)] xl:active:bg-[linear-gradient(180deg,rgb(24_116_62/0.95),rgb(14_96_50/0.98))] xl:focus-visible:outline-2 xl:focus-visible:outline-offset-2 xl:focus-visible:outline-[#765f9a] ${DISABLED}`

/** The alarm action (archive, delete, close — Desktop / Shared / Alert confirmation), built like the secondary: white
    glass with a red-lilac label and rim (the design system's color/destructive #b02fc0, 5.2:1), so it does not call
    for a click more than Cancel does; on hover and press it fills with that colour, as the secondary fills with lilac. */
export const GLASS_ALARM = `xl:border xl:border-[rgb(176_47_192/0.4)] xl:bg-[linear-gradient(180deg,rgb(255_255_255/0.78),rgb(244_234_246/0.7))] xl:text-[#b02fc0] xl:shadow-[0_2px_8px_rgb(176_47_192/0.1),inset_0_1px_0_rgb(255_255_255/0.7)] xl:backdrop-blur-[12px] xl:transition-[color,box-shadow,border-color] xl:hover:border-[rgb(176_47_192/0.5)] xl:hover:bg-[linear-gradient(180deg,rgb(190_70_206/0.92),rgb(176_47_192/0.97))] xl:hover:text-white xl:hover:shadow-[0_3px_10px_rgb(176_47_192/0.22),inset_0_1px_0_rgb(255_255_255/0.22)] xl:active:bg-[linear-gradient(180deg,rgb(160_38_176/0.95),rgb(136_26_152/0.98))] xl:active:text-white xl:focus-visible:outline-2 xl:focus-visible:outline-offset-2 xl:focus-visible:outline-[#765f9a] ${DISABLED}`
