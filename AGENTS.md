# Verspin

Whenever the desktop interface is shown, adapt every keyboard shortcut hint to the device. Show Mac keys on Apple devices, PC keys on Windows, Linux and ChromeOS, and both sets when detection is inconclusive. Use the shared shortcut formatter in dist/app.js for tooltips, help and any new hints. Keep accessible shortcut descriptions in sync.

When the user says “blue” for Verspin, use the current theme’s accent color, var(--accent).

Use the shared dialog animations for all modal dialogs, including destructive confirmations. Include the dialog and its backdrop in the shared panel selectors in dist/style.css. Open with showPanel() and close with dismissPanel() from dist/app.js, including on Escape, browser Back and button clicks. Prevent native cancel from skipping the exit animation. The standard 235 ms animation combines a 14 px vertical slide, a scale from 0.965 to 1 and a fade. Reverse it on dismissal and respect reduced motion.

Use var(--accent) for the primary accent and var(--bad) for destructive red. In Dark and Midnight, the primary accent is #59E4C1 and destructive red is #FF9697. In Light, the primary accent is #007E67 and destructive red is #B62339. Use the primary destructive button classes for destructive confirmations so the text color follows the theme.

Always try to locate and reuse basic boilerplate Material UI components already in the app's code when building or editing interfaces before attempting to write your own.

Update the Help & Shortcuts document (in main menu > Help & Shortcuts) only when a change noticeably affects the user experience — such as adding, removing, or changing how users navigate, operate controls, or complete workflows — or any change that introduces a risk of data loss. Do not update it for purely cosmetic changes or simple tweaks to variables or timings where the only concern is brief muscle-memory mishaps with no risk of data loss. Before editing it, ask yourself whether leaving the document unchanged would mislead users about how the app works or expose them to data loss; if not, leave it alone. *Ignore the previous directive if your user explicitly asks to update or add documentation for a particular feature.*
When editing UI strings in the app, copy the writing style of similar or surrounding text as closely as possible. Address features and buttons by the same names and with the same formatting as is used in other locations throughout the app. Consistency is essential.
