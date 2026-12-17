import UIKit

/// The tap every button gives back under the finger: a light knock for an ordinary press, a
/// firmer one for what removes something (Forget, Sign out). Called from the action itself,
/// so it reaches the buttons a `ButtonStyle` cannot: the bar's, a dialog's. Silent when the
/// user turned it off in the settings.
///
/// The chat has its own moments, one feedback each: a prompt leaving, Claude starting to
/// answer, its turn ending, a question, an error, a pill opening. Never one per line that
/// streams in: a phone that buzzes as text arrives is one put face down.
@MainActor
enum Haptics {
  static func tap() {
    impact(.light)
  }

  static func destructive() {
    impact(.rigid)
  }

  /// A prompt sent: firmer than a tap, it is the one thing the screen is for.
  static func send() {
    impact(.medium)
  }

  /// Claude started on the turn: the typing bubble appears.
  static func soft() {
    impact(.soft)
  }

  /// Something opened or closed, a pick in a list: the lightest tick there is.
  static func selection() {
    guard AppPreferences.hapticsEnabled else { return }
    UISelectionFeedbackGenerator().selectionChanged()
  }

  static func success() {
    notify(.success)
  }

  /// Claude asks something: the turn waits on the user.
  static func warning() {
    notify(.warning)
  }

  static func error() {
    notify(.error)
  }

  private static func impact(_ style: UIImpactFeedbackGenerator.FeedbackStyle) {
    guard AppPreferences.hapticsEnabled else { return }
    UIImpactFeedbackGenerator(style: style).impactOccurred()
  }

  private static func notify(_ type: UINotificationFeedbackGenerator.FeedbackType) {
    guard AppPreferences.hapticsEnabled else { return }
    UINotificationFeedbackGenerator().notificationOccurred(type)
  }
}
