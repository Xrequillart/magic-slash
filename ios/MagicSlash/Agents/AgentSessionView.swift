import SwiftUI

/// What opens when a session is tapped: the agent's conversation, read live from the paired
/// Mac (PROTOCOL.md §11), with its pending question at the end and a Liquid Glass composer
/// floating over it. Not paired yet: a way to pair. The cloud details live behind the Info
/// button.
struct AgentSessionView: View {
  @Environment(\.theme) private var theme

  let store: AgentStore
  let relay: RelayStore
  let agentId: String

  private enum Sheet: String, Identifiable {
    case info, pair
    var id: String { rawValue }
  }

  @State private var sheet: Sheet?
  /// Whether the thread is read at its end: only then does a new line pull it down.
  @State private var atBottom = true
  /// The thread's visible height, to tell where its end marker sits.
  @State private var viewportHeight: CGFloat = 0
  /// Where the end marker last sat in the thread, read again when the viewport resizes: the
  /// marker can report before the viewport has a height, and a thread that never moves
  /// would keep that first wrong reading.
  @State private var markerY: CGFloat = 0
  /// Whether the thread was taken to its end once it arrived: the first transcript lands
  /// after the screen opens, so the scroll view's initial anchor alone misses it.
  @State private var landed = false

  var body: some View {
    Group {
      if let agent = store.agent(id: agentId) {
        Group {
          if isPaired {
            paired(agent)
          } else {
            ScrollView {
              notPaired
                .padding(16)
                .frame(maxWidth: .infinity)
            }
          }
        }
        .navigationTitle(agent.title)
        .toolbar {
          if #available(iOS 26, *) {
            // The card draws its own glass: the bar's shared one would sit behind it twice.
            ToolbarItem(placement: .principal) {
              SessionTitle(title: agent.title)
            }
            .sharedBackgroundVisibility(.hidden)
          } else {
            ToolbarItem(placement: .principal) {
              SessionTitle(title: agent.title)
            }
          }
          ToolbarItem(placement: .topBarTrailing) {
            Button("Info", systemImage: "info.circle") {
              Haptics.tap()
              sheet = .info
            }
              .tint(theme.ink)
              .foregroundStyle(theme.ink)
          }
        }
      } else {
        MessageScreen(
          systemImage: "archivebox",
          title: "Session closed",
          message: "This session was archived or deleted on the desktop."
        )
      }
    }
    .background(theme.bg.ignoresSafeArea())
    .navigationBarTitleDisplayMode(.inline)
    .sheet(item: $sheet) { sheet in
      switch sheet {
      case .info:
        NavigationStack {
          AgentDetailView(store: store, relay: relay, agentId: agentId)
            .toolbar {
              CloseToolbarItem { self.sheet = nil }
            }
        }
      case .pair:
        PairingView(relay: relay)
      }
    }
  }

  /// Paired means at least one Mac this iPhone can still read: pairings lost to a Face ID
  /// change do not count.
  private var isPaired: Bool {
    !relay.macs.isEmpty && !relay.needsRepair
  }

  // MARK: Paired

  @ViewBuilder
  private func paired(_ agent: Agent) -> some View {
    let runtime = relay.runtime(for: agent.appAgentId)
    let chat = agent.appAgentId.flatMap { relay.chats[$0] }
    let typing = chat != nil && runtime?.state == "working" && runtime?.question == nil
    ScrollViewReader { proxy in
      ScrollView {
        VStack(spacing: 16) {
          if let chat, chat.entries.isEmpty, chat.queue.isEmpty, runtime?.state != "working", runtime?.question == nil {
            // Nothing said yet: the desktop's robot, in the middle of the screen.
            ChatEmptyState()
              .containerRelativeFrame(.vertical)
          } else if let chat {
            ChatTranscriptView(chat: chat, typing: typing)
          } else {
            placeholder(runtime: runtime)
          }
          if let runtime, let appAgentId = agent.appAgentId, let question = runtime.question {
            // Answered here too: a prompt waits on it.
            QuestionCard(relay: relay, runtime: runtime, question: question, appAgentId: appAgentId)
              .id(question.token)
          }
          if typing {
            TypingRow()
              .transition(.opacity)
          }
          Color.clear.frame(height: 1).id(Self.bottom)
            .background {
              GeometryReader { marker in
                Color.clear.preference(key: BottomMarkerKey.self, value: marker.frame(in: .named(Self.thread)).minY)
              }
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 12)
        // Exactly the screen's width, not at least it: one row wider than the thread (a
        // rigid line, a table that misjudged its fit) made the scroll view take its width,
        // and the composer with it, both centred and cut on either side.
        .containerRelativeFrame(.horizontal)
      }
      .coordinateSpace(name: Self.thread)
      .background {
        GeometryReader { viewport in
          Color.clear
            .onAppear { viewportHeight = viewport.size.height; updateAtBottom() }
            .onChange(of: viewport.size.height) { _, height in
              viewportHeight = height
              updateAtBottom()
            }
        }
      }
      .openingAtBottom()
      .scrollDismissesKeyboard(.interactively)
      // A tap on the thread puts the keyboard away. Alongside the thread's own taps, so a
      // link or a question's choice still answers the same tap.
      .simultaneousGesture(
        TapGesture().onEnded {
          UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        }
      )
      // The desktop's `STICK_PX`: within 48 pt of the end counts as reading it. Above that,
      // the reader is looking at something, and the thread stays where they put it.
      .onPreferenceChange(BottomMarkerKey.self) { minY in
        markerY = minY
        updateAtBottom()
      }
      .onChange(of: scrollKey(chat: chat, runtime: runtime), initial: true) {
        if !landed {
          // Opening the session: straight to the newest line, whatever came in meanwhile.
          guard chat != nil else { return }
          landed = true
          land(proxy)
          return
        }
        guard atBottom else { return }
        withAnimation(.easeOut(duration: 0.2)) { proxy.scrollTo(Self.bottom, anchor: .bottom) }
      }
      .animation(.easeOut(duration: 0.2), value: typing)
      // The chat's moments, felt as they happen while the screen is open: Claude starting,
      // finishing or failing, a question for the user. Never per line streaming in.
      .onChange(of: runtime?.state) { old, new in
        guard old != nil, let new, old != new else { return }
        if new == "working" { Haptics.soft() }
        else if old == "working", new == "idle" || new == "completed" { Haptics.success() }
        else if new == "error" { Haptics.error() }
      }
      .onChange(of: runtime?.question?.token) { old, new in
        if new != nil, new != old { Haptics.warning() }
      }
      .onChange(of: failedTools(chat)) { old, new in
        if new > old, old >= 0 { Haptics.error() }
      }
      .safeAreaInset(edge: .bottom) {
        if let runtime, let appAgentId = agent.appAgentId {
          // The same size wherever the thread is read: it stays put as it scrolls under it.
          PromptComposer(relay: relay, runtime: runtime, appAgentId: appAgentId)
            // The thread fades into the page's own ground under the composer, from a little
            // above it to the screen's edge, so the field reads over whatever scrolls past.
            .background(alignment: .bottom) {
              LinearGradient(
                stops: [
                  .init(color: theme.bg.opacity(0), location: 0),
                  .init(color: theme.bg.opacity(0.85), location: 0.45),
                  .init(color: theme.bg, location: 1),
                ],
                startPoint: .top,
                endPoint: .bottom
              )
              .padding(.top, -48)
              .ignoresSafeArea(edges: .bottom)
              .allowsHitTesting(false)
            }
        }
      }
    }
    // Renewed while the screen is open (§11), and again as soon as the Mac, or the keys,
    // come back: the Mac stops sending once the lease runs out.
    .task(id: leaseKey(agent: agent, runtime: runtime)) {
      guard let appAgentId = agent.appAgentId, relay.keyState == .unlocked else { return }
      while !Task.isCancelled {
        await relay.requestChat(appAgentId: appAgentId)
        try? await Task.sleep(for: RelayStore.chatRenewal)
      }
    }
  }

  private static let bottom = "bottom"
  private static let thread = "thread"
  private static let stick: CGFloat = 48

  /// To the end without animation, then again once the rows (markdown, tables) have laid
  /// themselves out: the first pass can leave the end short of the bottom.
  private func land(_ proxy: ScrollViewProxy) {
    proxy.scrollTo(Self.bottom, anchor: .bottom)
    Task {
      try? await Task.sleep(for: .milliseconds(150))
      proxy.scrollTo(Self.bottom, anchor: .bottom)
    }
  }

  /// What moves the view to the newest line: a new entry, a tool settling, a question.
  private func scrollKey(chat: AgentChat?, runtime: AgentRuntime?) -> String {
    "\(chat?.entries.last?.id ?? "")|\(chat?.entries.count ?? 0)|\(chat?.queue.count ?? 0)|\(runtime?.question?.token ?? "")"
  }

  /// How many calls failed: one more is one error felt. -1 before the conversation lands,
  /// so the failures already in it when the screen opens are not.
  private func failedTools(_ chat: AgentChat?) -> Int {
    guard let chat else { return -1 }
    return chat.entries.filter {
      if case .tool(_, _, _, .error) = $0 { return true }
      return false
    }.count
  }

  private func leaseKey(agent: Agent, runtime: AgentRuntime?) -> String {
    "\(agent.appAgentId ?? "")|\(runtime?.macId ?? "")|\(runtime?.isCurrent == true)|\(relay.keyState == .unlocked)"
  }

  private func updateAtBottom() {
    atBottom = markerY <= viewportHeight + Self.stick
  }

  /// No conversation to show yet, and why.
  @ViewBuilder
  private func placeholder(runtime: AgentRuntime?) -> some View {
    switch relay.keyState {
    case .locked(let message):
      ChatPlaceholder(systemImage: "lock.fill", title: "Locked", message: message) {
        Button("Unlock") {
          Haptics.tap()
          Task { await relay.unlock() }
        }
          .font(.cera(.body, .semibold))
          .buttonStyle(.borderedProminent)
          .tint(theme.accent)
      }
    case .unavailable(let message):
      ChatPlaceholder(systemImage: "lock.slash", title: "Unavailable", message: message)
    case .idle, .unlocking, .unlocked:
      if let runtime {
        if runtime.isCurrent {
          ChatPlaceholder(systemImage: nil, title: "Loading the conversation…", message: nil)
        } else {
          ChatPlaceholder(
            systemImage: "wifi.slash",
            title: "\(runtime.macName) is offline",
            message: "The conversation shows here once the Mac is back."
          ) {
            ReconnectButton(relay: relay)
              .font(.cera(.body, .semibold))
              .buttonStyle(.bordered)
              .padding(.top, 6)
          }
        }
      } else {
        ChatPlaceholder(
          systemImage: "laptopcomputer.slash",
          title: "Not running on a paired Mac",
          message: "Open this session in the desktop app to follow it here."
        )
      }
    }
  }

  // MARK: Not paired

  private var notPaired: some View {
    VStack(spacing: 24) {
      StatusHeader(
        systemImage: "link.badge.plus",
        tint: theme.textSecondary,
        title: relay.needsRepair ? "Pair your Mac again" : "Not paired with a Mac",
        message: relay.needsRepair
          ? "Face ID changed on this iPhone, so its Macs were unpaired."
          : "Pair this iPhone with the desktop app to follow this session live."
      )

      Button {
        Haptics.tap()
        sheet = .pair
      } label: {
        Label("Pair a Mac", systemImage: "qrcode.viewfinder")
          .font(.cera(.body, .semibold))
          .frame(maxWidth: .infinity)
          .padding(.vertical, 6)
      }
      .buttonStyle(.borderedProminent)
      .tint(theme.accent)
    }
    .padding(.top, 40)
  }
}

/// The bar's title: the session's name, on a Liquid Glass card as tall as the bar's round
/// buttons either side of it, so the three read as one row.
private struct SessionTitle: View {
  @Environment(\.theme) private var theme
  let title: String

  var body: some View {
    Text(title)
      .font(.cera(.headline))
      .foregroundStyle(theme.ink)
      .lineLimit(1)
      .truncationMode(.tail)
      .padding(.horizontal, 18)
      .frame(height: 44)
      .liquidGlass(in: Capsule(), interactive: false)
  }
}

/// Where the conversation will be, while there is none to show.
private struct ChatPlaceholder<Action: View>: View {
  @Environment(\.theme) private var theme
  let systemImage: String?
  let title: String
  let message: String?
  @ViewBuilder var action: Action

  var body: some View {
    VStack(spacing: 10) {
      if let systemImage {
        Image(systemName: systemImage)
          .font(.system(size: 36))
          .foregroundStyle(theme.iconMuted)
      } else {
        ProgressView().tint(theme.textSecondary)
      }
      Text(title)
        .font(.cera(.headline))
        .foregroundStyle(theme.ink)
        .multilineTextAlignment(.center)
      if let message {
        Text(message)
          .font(.cera(.subheadline))
          .foregroundStyle(theme.textSecondary)
          .multilineTextAlignment(.center)
      }
      action
    }
    .frame(maxWidth: .infinity)
    .padding(.top, 80)
  }
}

extension ChatPlaceholder where Action == EmptyView {
  init(systemImage: String?, title: String, message: String?) {
    self.init(systemImage: systemImage, title: title, message: message) { EmptyView() }
  }
}

/// A large icon, a title and one line under it: the state of the link at a glance.
private struct StatusHeader: View {
  @Environment(\.theme) private var theme
  let systemImage: String
  let tint: Color
  let title: String
  let message: String

  var body: some View {
    VStack(spacing: 10) {
      Image(systemName: systemImage)
        .font(.system(size: 44))
        .foregroundStyle(tint)
      Text(title)
        .font(.cera(.title3, .semibold))
        .foregroundStyle(theme.ink)
        .multilineTextAlignment(.center)
      Text(message)
        .font(.cera(.subheadline))
        .foregroundStyle(theme.textSecondary)
        .multilineTextAlignment(.center)
    }
    .padding(.top, 16)
  }
}

/// Where the thread's end marker sits, in the scroll view's own space.
private struct BottomMarkerKey: PreferenceKey {
  static let defaultValue: CGFloat = 0
  static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) {
    value = nextValue()
  }
}

private extension View {
  /// Opens the thread at its end. From iOS 18, only that: the anchor's other roles would
  /// also hold the end in place as the thread grows, moving whatever the reader scrolled
  /// up to. Following new lines is `atBottom`'s call alone.
  @ViewBuilder
  func openingAtBottom() -> some View {
    if #available(iOS 18, *) {
      defaultScrollAnchor(.bottom, for: .initialOffset)
    } else {
      defaultScrollAnchor(.bottom)
    }
  }
}
