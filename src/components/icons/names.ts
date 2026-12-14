/**
 * The icon roles this SDK draws, by MEANING rather than by glyph name.
 *
 * This is the boundary that lets the set underneath change without touching a
 * call site: a screen asks for 'close', and `icons/map.ts` decides what that
 * looks like. Adding a role here means adding its glyph there.
 */

export type IconName =
  // chrome
  | 'close'
  | 'back'
  | 'moon'
  | 'sun'
  | 'check'
  | 'lock'
  | 'alert'
  | 'triangle-alert'
  | 'flask'
  | 'refresh'
  | 'refresh-ccw'
  | 'maximize'
  | 'minimize'
  | 'calendar'
  | 'image'
  | 'chevron-left'
  | 'chevron-right'
  | 'arrow-right'
  // the wrong-country sheet's comparison, between the picked country and the document's
  | 'swap-horizontal'
  | 'chevron-down'
  // a select's closed field, as the web SDK's (Hugeicons ArrowUpDown, its ChevronsUpDown)
  | 'chevrons-up-down'
  // consent hero + process steps
  | 'shield'
  | 'badge-check'
  | 'circle-dashed'
  | 'circle-check'
  | 'circle-help'
  | 'circle-x'
  | 'building-2'
  | 'stamp'
  | 'user'
  | 'glasses'
  | 'sparkles'
  | 'user-plus'
  | 'plus'
  | 'info'
  | 'users'
  | 'scan-line'
  | 'scan-face'
  | 'nfc'
  | 'filter'
  | 'pen-line'
  | 'pencil'
  | 'pencil-line'
  | 'search'
  | 'zap'
  | 'link'
  | 'copy'
  | 'share'
  | 'zap-off'
  | 'timer'
  // id-type glyphs
  | 'fingerprint'
  | 'credit-card'
  | 'globe'
  | 'car'
  | 'vote'
  | 'file-text'
  | 'house'
  | 'landmark'
  | 'id-card'
  | 'contact'
  | 'passport'
  | 'camera'
  // the document camera's "Select camera" button (viewfinder/CameraChooser.tsx)
  | 'switch-camera'
  | 'mic'
  | 'camera-off'
  | 'video-off'
  | 'upload'
  // the upload error sheet (components/UploadErrorSheet.tsx)
  | 'wifi-off'
  | 'x'
  // address collection (map picker + the presence milestone track)
  | 'map-pin'
  | 'map-pin-house'
  | 'map-pin-check'
  | 'map-pinned'
  // the Toden address book (save + reuse a saved address)
  | 'book-user'
  | 'radar'
  | 'bell-ring'
  | 'sliders'
  | 'locate'
  | 'minus'
  | 'lightbulb'
  // contact verification (OTP channels + step footer)
  | 'mail'
  | 'smartphone'
  | 'message-square'
  | 'message-circle';
