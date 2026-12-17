import SwiftUI

/// The conversation of one agent, drawn as the desktop chat draws it (`ChatView` in
/// design-system/desktop/ChatView.tsx), as a messaging app would: the user's prompts in
/// solid accent bubbles on the right, Claude's side in grey bubbles with its avatar at the
/// foot of each run, the tool calls as pills under what it says, kept, filtered or folded
/// as the desktop's `chatToolDetail` setting says, and the prompts still queued at the end.
struct ChatTranscriptView: View {
  @Environment(\.theme) private var theme
  @Environment(\.chatToolDetail) private var toolDetail
  let chat: AgentChat
  /// The typing bubble shows under the thread: it wears the avatar, so the last run of
  /// Claude's side gives its own up, as the desktop's `ReplyRow` does.
  var typing = false

  var body: some View {
    let blocks = ChatBlock.build(ChatLine.shape(chat.entries, detail: toolDetail))
    // Not lazy: the Mac sends at most 80 entries, and a lazy stack's estimated heights made
    // the scroll to the end land below the thread, on an empty screen, after each update.
    VStack(alignment: .leading, spacing: 12) {
      if chat.hasEarlier {
        Text("Earlier messages are on the Mac")
          .font(.cera(.caption))
          .foregroundStyle(theme.textSecondary)
          .frame(maxWidth: .infinity)
          .padding(.bottom, 4)
      }
      ForEach(Array(blocks.enumerated()), id: \.element.id) { index, block in
        switch block {
        case .prompt(_, let text):
          UserBubble(text: text, queued: false)
        case .notice(_, let text):
          NoticeLine(text: text)
        case .reply(_, let lines):
          ReplyRow(avatar: !(typing && index == blocks.count - 1 && chat.queue.isEmpty)) {
            ForEach(lines) { line in
              switch line {
              case .entry(let entry): ReplyLineView(entry: entry)
              case .group(_, let tools): ToolGroup(tools: tools)
              }
            }
          }
        }
      }
      ForEach(chat.queue) { queued in
        UserBubble(text: queued.text, queued: true)
      }
    }
  }
}

/// The thread cut the desktop's way (`TurnBlock`): each prompt on its own, then Claude's
/// side in runs, a notice (Claude Code's, not Claude's) breaking a run and spanning both
/// sides.
enum ChatBlock: Identifiable {
  case prompt(id: String, text: String)
  case notice(id: String, text: String)
  case reply(id: String, lines: [ChatLine])

  var id: String {
    switch self {
    case .prompt(let id, _), .notice(let id, _), .reply(let id, _): id
    }
  }

  static func build(_ lines: [ChatLine]) -> [ChatBlock] {
    var blocks: [ChatBlock] = []
    var run: [ChatLine] = []
    func flush() {
      if let first = run.first { blocks.append(.reply(id: "reply-\(first.id)", lines: run)) }
      run = []
    }
    for line in lines {
      switch line {
      case .entry(.user(let id, let text, _)):
        flush()
        blocks.append(.prompt(id: id, text: text))
      case .entry(.notice(let id, let text)):
        flush()
        blocks.append(.notice(id: id, text: text))
      default:
        run.append(line)
      }
    }
    flush()
    return blocks
  }
}

/// A line of the thread: an entry, or a run of tool calls folded into one.
enum ChatLine: Identifiable {
  case entry(RemoteChatEntry)
  case group(id: String, tools: [ToolCall])

  struct ToolCall: Identifiable, Equatable {
    let id: String
    let name: String
    let summary: String
    let status: RemoteChatEntry.ToolStatus
  }

  var id: String {
    switch self {
    case .entry(let entry): entry.id
    case .group(let id, _): id
    }
  }

  /// The tools whose line `changes` keeps: they change files or run commands.
  private static let changeTools: Set<String> = ["Edit", "MultiEdit", "Write", "NotebookEdit", "Bash"]

  /// `shapeEntries` in ChatView.tsx: every call, only the ones that change something (or
  /// failed), or each run of two calls or more as one line.
  static func shape(_ entries: [RemoteChatEntry], detail: ChatToolDetail) -> [ChatLine] {
    switch detail {
    case .all:
      return entries.map(ChatLine.entry)
    case .changes:
      return entries.filter { entry in
        guard case .tool(_, let name, _, let status) = entry else { return true }
        return changeTools.contains(name) || status == .error
      }.map(ChatLine.entry)
    case .grouped:
      var lines: [ChatLine] = []
      var run: [ToolCall] = []
      func flush() {
        if run.count == 1, let only = run.first {
          lines.append(.entry(.tool(id: only.id, name: only.name, summary: only.summary, status: only.status)))
        } else if run.count > 1 {
          lines.append(.group(id: "group-\(run[0].id)", tools: run))
        }
        run = []
      }
      for entry in entries {
        if case .tool(let id, let name, let summary, let status) = entry {
          run.append(ToolCall(id: id, name: name, summary: summary, status: status))
        } else {
          flush()
          lines.append(.entry(entry))
        }
      }
      flush()
      return lines
    }
  }
}

/// Claude's side of the conversation: its bubbles and pills in one column, with its avatar
/// at the foot, facing the prompts on the right. `avatar: false` keeps the avatar's place
/// empty, for the typing bubble under it to wear.
struct ReplyRow<Content: View>: View {
  var avatar = true
  @ViewBuilder var content: Content

  var body: some View {
    HStack(alignment: .bottom, spacing: 8) {
      ClaudeAvatar()
        .opacity(avatar ? 1 : 0)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 6) {
        content
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

/// Claude Code's mark in a round tile: the desktop's reply avatar.
struct ClaudeAvatar: View {
  @Environment(\.theme) private var theme

  var body: some View {
    ClaudeCodeMark()
      .frame(width: 18, height: 18)
      .frame(width: 32, height: 32)
      .background(Circle().fill(theme.ink.opacity(0.1)))
  }
}

/// The grey plate a reply is written on: the desktop's `REPLY_BUBBLE`.
struct ReplyBubble: ViewModifier {
  @Environment(\.theme) private var theme

  func body(content: Content) -> some View {
    content
      .padding(.horizontal, 16)
      .padding(.vertical, 14)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(theme.ink.opacity(0.07)))
  }
}

/// One line of Claude's side: what it said, or a call it made.
private struct ReplyLineView: View {
  @Environment(\.theme) private var theme
  let entry: RemoteChatEntry

  var body: some View {
    switch entry {
    case .assistant(_, let text, let cut):
      VStack(alignment: .leading, spacing: 6) {
        // The `★ Insight` asides and `━━━` documents are cards of their own; the text
        // around them goes in bubbles.
        ChatMarkdownView(text: text, bubbled: true)
        if cut {
          Label("Cut: the rest is on the Mac", systemImage: "scissors")
            .font(.cera(.caption))
            .foregroundStyle(theme.textSecondary)
            .padding(.leading, 4)
        }
      }
    case .tool(_, let name, let summary, let status):
      ToolPill(status: status, names: [name], title: name, detail: summary)
    case .user, .notice:
      // Cut out of the run by `ChatBlock`.
      EmptyView()
    }
  }
}

/// A prompt the user sent, or one Claude Code still holds (dashed, "Queued"): the
/// desktop's `PromptBubble`, solid accent with the text the theme puts on it, at most four
/// fifths of the width. ONE LINE IS A PILL; a prompt that wraps takes the softer corners.
///
/// A long prompt is folded past `foldLines`, faded out above a button that opens it whole:
/// a page-long prompt would otherwise push its own answer off the screen.
private struct UserBubble: View {
  @Environment(\.theme) private var theme
  let text: String
  let queued: Bool

  @State private var expanded = false
  /// The text's whole height, and the height it is shown at: folded when they differ.
  @State private var fullHeight: CGFloat = 0
  @State private var shownHeight: CGFloat = 0
  /// Whether it was ever cut at the fold: then it keeps its button, opened or not.
  @State private var canFold = false

  private static let foldLines = 12

  private var folded: Bool { canFold && !expanded }

  private func measure() {
    guard !expanded else { return }
    canFold = fullHeight > shownHeight + 1
  }

  var body: some View {
    VStack(alignment: .trailing, spacing: 4) {
      VStack(alignment: .leading, spacing: 8) {
        Text(text)
          .font(.cera(.body))
          .foregroundStyle(queued ? theme.ink : theme.onBrand)
          .lineSpacing(ChatText.lineSpacing)
          .lineLimit(expanded ? nil : Self.foldLines)
          .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { shownHeight = $0; measure() }
          .background(alignment: .top) {
            // The same text unclamped, unseen: how tall it would be in full.
            Text(text)
              .font(.cera(.body))
              .lineSpacing(ChatText.lineSpacing)
              .fixedSize(horizontal: false, vertical: true)
              .hidden()
              .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { fullHeight = $0; measure() }
          }
          .mask {
            LinearGradient(
              stops: folded
                ? [.init(color: .black, location: 0), .init(color: .black, location: 0.75), .init(color: .black.opacity(0.15), location: 1)]
                : [.init(color: .black, location: 0), .init(color: .black, location: 1)],
              startPoint: .top,
              endPoint: .bottom
            )
          }
        if canFold {
          Button {
            Haptics.selection()
            withAnimation(.snappy(duration: 0.25)) { expanded.toggle() }
          } label: {
            Text(expanded ? "Show less" : "Show all")
              .font(.cera(.footnote, .medium))
              .foregroundStyle(queued ? theme.ink : theme.onBrand)
              .padding(.horizontal, 12)
              .frame(height: 28)
              .background(Capsule().fill((queued ? theme.ink : theme.onBrand).opacity(0.2)))
          }
          .buttonStyle(.plain)
        }
      }
      .padding(.horizontal, 15)
      .padding(.vertical, 9)
      .background {
        // Measured, not guessed: a single line is a pill, anything taller a card.
        GeometryReader { box in
          let shape = RoundedRectangle(cornerRadius: box.size.height < 44 ? box.size.height / 2 : 18, style: .continuous)
          if queued {
            shape.fill(theme.surfaceSubtle)
              .overlay(shape.strokeBorder(theme.lineStrong, style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
          } else {
            shape.fill(theme.accent)
          }
        }
      }
      .contextMenu {
        Button("Copy", systemImage: "doc.on.doc") {
          UIPasteboard.general.string = text
        }
      }
      if queued {
        Label("Queued", systemImage: "clock")
          .font(.cera(.caption2, .semibold))
          .foregroundStyle(theme.textSecondary)
      }
    }
    // `max-w-[80%]`: a short prompt hugs its text, a long one wraps at four fifths.
    .frame(maxWidth: .infinity, alignment: .trailing)
    .padding(.leading, 56)
  }

}

/// What a local slash command printed: `NoticeLine`, an info mark and monospaced text,
/// across both sides of the thread.
private struct NoticeLine: View {
  @Environment(\.theme) private var theme
  let text: String

  var body: some View {
    HStack(alignment: .top, spacing: 10) {
      Image(systemName: "info.circle")
        .font(.system(size: 13))
        .foregroundStyle(theme.icon)
        .padding(.top, 1)
      Text(text)
        .font(.system(size: 11, design: .monospaced))
        .foregroundStyle(theme.textSecondary)
        .textSelection(.enabled)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(theme.lineSubtle, lineWidth: 1))
  }
}

/// How a call, or a run of them, is going: a spinner while running, the red alert when it
/// failed, the green check once done.
private struct ToolStatusMark: View {
  @Environment(\.theme) private var theme
  let status: RemoteChatEntry.ToolStatus

  var body: some View {
    Group {
      switch status {
      case .running:
        ProgressView().controlSize(.mini).tint(theme.textSecondary)
      case .error:
        Image(systemName: "exclamationmark.circle").foregroundStyle(theme.red)
      case .done:
        Image(systemName: "checkmark").foregroundStyle(theme.green)
      }
    }
    .font(.system(size: 12, weight: .semibold))
    .frame(width: 16, height: 16)
  }
}

/// A PILL UNDER THE BUBBLES, the desktop's `ToolGroup` button: how the call or run is
/// going, its marks, what it was, and what it ran on.
private struct ToolPill: View {
  @Environment(\.theme) private var theme
  let status: RemoteChatEntry.ToolStatus
  let names: [String]
  let title: String
  let detail: String
  var chevron: Bool? = nil

  var body: some View {
    HStack(spacing: 8) {
      ToolStatusMark(status: status)
      ToolMarkStack(names: names)
      Text(title)
        .font(.cera(.footnote, .medium))
        .foregroundStyle(theme.ink)
        .lineLimit(1)
        .fixedSize()
      Text(detail)
        .font(.system(.caption, design: .monospaced))
        .foregroundStyle(theme.textSecondary.opacity(0.7))
        .lineLimit(1)
        .truncationMode(.middle)
      if let chevron {
        Image(systemName: "chevron.right")
          .font(.system(size: 11, weight: .semibold))
          .foregroundStyle(theme.icon)
          .rotationEffect(.degrees(chevron ? 90 : 0))
      }
    }
    .padding(.leading, 10)
    .padding(.trailing, 12)
    .frame(height: 32)
    .background(Capsule().fill(theme.ink.opacity(0.05)))
    .accessibilityElement(children: .combine)
  }
}

/// One tool call on one line, inside an opened run.
private struct ToolLine: View {
  @Environment(\.theme) private var theme
  let name: String
  let summary: String
  let status: RemoteChatEntry.ToolStatus

  var body: some View {
    HStack(spacing: 8) {
      ToolStatusMark(status: status)
      ToolMarkStack(names: [name])
      Text(name)
        .font(.cera(.footnote, .medium))
        .foregroundStyle(theme.ink)
        .lineLimit(1)
        .layoutPriority(1)
      Text(summary)
        .font(.system(.caption, design: .monospaced))
        .foregroundStyle(theme.textSecondary.opacity(0.7))
        .lineLimit(1)
        .truncationMode(.middle)
    }
    .padding(.horizontal, 8)
    .padding(.vertical, 4)
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }
}

/// A run of tool calls on one pill (`toolDetail: grouped`): a spinner while one runs, then
/// the mark of the LAST call, as the desktop reads it (a call that failed and was retried
/// with success leaves the run green). A tap opens it on its own lines.
private struct ToolGroup: View {
  @Environment(\.theme) private var theme
  let tools: [ChatLine.ToolCall]
  @State private var open = false

  private var status: RemoteChatEntry.ToolStatus {
    if tools.contains(where: { $0.status == .running }) { return .running }
    return tools.last?.status == .error ? .error : .done
  }

  private var names: String {
    var seen = Set<String>()
    return tools.map(\.name).filter { seen.insert($0).inserted }.joined(separator: ", ")
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Button {
        Haptics.selection()
        withAnimation(.snappy(duration: 0.2)) { open.toggle() }
      } label: {
        ToolPill(status: status, names: tools.map(\.name), title: String(localized: "\(tools.count) actions"), detail: names, chevron: open)
          .contentShape(Capsule())
      }
      .buttonStyle(.plain)
      .accessibilityValue(open ? "Expanded" : "Collapsed")

      if open {
        VStack(alignment: .leading, spacing: 0) {
          ForEach(tools) { tool in
            ToolLine(name: tool.name, summary: tool.summary, status: tool.status)
          }
        }
        .padding(.leading, 8)
        .overlay(alignment: .leading) {
          Rectangle().fill(theme.lineSubtle).frame(width: 1)
        }
        .padding(.leading, 20)
        .transition(.opacity)
      }
    }
  }
}

/// SOMEBODY IS TYPING, the desktop's `TypingBubble`: three dots hopping in turn in a
/// one-line bubble, with Claude's avatar, while a turn runs. Still under Reduce Motion.
struct TypingRow: View {
  var body: some View {
    ReplyRow {
      TypingBubble()
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text("Claude is working…"))
  }
}

private struct TypingBubble: View {
  @Environment(\.theme) private var theme
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    Group {
      if reduceMotion {
        dots(at: nil)
      } else {
        TimelineView(.animation) { context in
          dots(at: context.date.timeIntervalSinceReferenceDate)
        }
      }
    }
    .padding(.horizontal, 16)
    .frame(height: 36)
    .background(Capsule().fill(theme.ink.opacity(0.1)))
  }

  private func dots(at time: TimeInterval?) -> some View {
    HStack(spacing: 4) {
      ForEach(0..<3, id: \.self) { index in
        let hop = time.map { Self.hop(at: $0 - Double(index) * 0.15) } ?? 0
        Circle()
          .fill(theme.ink)
          .frame(width: 6, height: 6)
          .opacity(time == nil ? 0.7 : 0.45 + 0.55 * hop)
          .offset(y: -4 * hop)
      }
    }
  }

  /// `ds-typing-hop`: up at 30% of the 1.2 s cycle, down by 60%, eased.
  private static func hop(at time: TimeInterval) -> CGFloat {
    let t = (time / 1.2).truncatingRemainder(dividingBy: 1)
    let p = CGFloat(t < 0 ? t + 1 : t)
    guard p < 0.6 else { return 0 }
    let local = p < 0.3 ? p / 0.3 : (0.6 - p) / 0.3
    return local * local * (3 - 2 * local)
  }
}

/// The empty session, as the desktop shows it: the robot, "Claude Code", and one line.
struct ChatEmptyState: View {
  @Environment(\.theme) private var theme

  var body: some View {
    VStack(spacing: 20) {
      ClaudeCodeMascot(greeting: String(localized: "Hello!"))
        .frame(width: 96, height: 96)
      VStack(spacing: 6) {
        Text("Claude Code")
          .font(.cera(.body, .medium))
          .foregroundStyle(theme.ink)
        Text("Nothing said yet in this session.")
          .font(.cera(.subheadline))
          .foregroundStyle(theme.textSecondary.opacity(0.6))
          .multilineTextAlignment(.center)
      }
    }
    .frame(maxWidth: .infinity)
    .padding(.horizontal, 24)
  }
}

// MARK: - Liquid Glass

extension View {
  /// Liquid Glass on iOS 26, like the system bar's buttons; a thin material before it.
  /// `interactive` makes it answer the touch, which a control wants and a card does not.
  func liquidGlass<S: Shape>(in shape: S, tint: Color? = nil, interactive: Bool = true) -> some View {
    modifier(LiquidGlass(shape: shape, tint: tint, interactive: interactive))
  }
}

/// Glass reads on a dark page, which it lightens, and fades on a light one: white glass over
/// white, and a large pane of it even turns a murky grey as it adapts to what it holds. On a
/// light theme a control keeps its glass and gains an edge and a lift (a hairline, a soft
/// shadow over an opaque ground); a card, which does not answer the touch, drops the glass
/// for that solid ground alone.
private struct LiquidGlass<S: Shape>: ViewModifier {
  @Environment(\.theme) private var theme
  let shape: S
  let tint: Color?
  let interactive: Bool

  func body(content: Content) -> some View {
    if theme.isDark {
      glass(content)
    } else {
      Group {
        if interactive {
          glass(content)
        } else {
          content.background(shape.fill(tint ?? .clear))
        }
      }
      .background(shape.fill(theme.bg).shadow(color: .black.opacity(0.1), radius: 10, y: 3))
      .overlay(shape.stroke(theme.line, lineWidth: 1).allowsHitTesting(false))
    }
  }

  @ViewBuilder
  private func glass(_ content: Content) -> some View {
    if #available(iOS 26, *) {
      let glass = tint.map { Glass.regular.tint($0) } ?? Glass.regular
      content.glassEffect(glass.interactive(interactive), in: shape)
    } else {
      content
        .background(shape.fill(.ultraThinMaterial))
        .background(shape.fill(tint?.opacity(0.85) ?? .clear))
    }
  }
}
