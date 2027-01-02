# Verspin

Whenever the desktop interface is shown, adapt every keyboard shortcut hint to the device. Show Mac keys on Apple devices, PC keys on Windows, Linux and ChromeOS, and both sets when detection is inconclusive. Use the shared shortcut formatter in dist/app.js for tooltips, help and any new hints. Keep accessible shortcut descriptions in sync.

When the user says “blue” for Verspin, use the current theme’s accent color, var(--accent).

Use the shared dialog animations for all modal dialogs, including destructive confirmations. Include the dialog and its backdrop in the shared panel selectors in dist/style.css. Open with showPanel() and close with dismissPanel() from dist/app.js, including on Escape, browser Back and button clicks. Prevent native cancel from skipping the exit animation. The standard 235 ms animation combines a 14 px vertical slide, a scale from 0.965 to 1 and a fade. Reverse it on dismissal and respect reduced motion.

Use var(--accent) for the primary accent and var(--bad) for destructive red. In Dark and Midnight, the primary accent is #59E4C1 and destructive red is #FF9697. In Light, the primary accent is #007E67 and destructive red is #B62339. Use the primary destructive button classes for destructive confirmations so the text color follows the theme.
