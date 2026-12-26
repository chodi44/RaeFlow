import SwiftUI
import AVFoundation
import MediaPlayer
import SceneKit
import AuthenticationServices
import Combine

// MARK: - Models

struct RFTrack: Identifiable, Codable, Equatable {
    let id: String
    let title: String
    let artist: String
    let album: String?
    let cover: String?
    let coverXl: String?
    let previewUrl: String?
    let duration: Double?
    let qualityLabel: String?
    let codec: String?
    let sampleRate: Double?
    let bitDepth: Int?
    let language: String?
    let genre: String?

    var displayCover: URL? {
        let raw = coverXl ?? cover ?? ""
        if raw.hasPrefix("/") {
            return URL(string: "\(RFApi.baseURL)\(raw)")
        }
        return URL(string: raw)
    }

    var resolvedStreamURL: URL? {
        guard let raw = previewUrl, !raw.isEmpty else { return nil }
        if raw.hasPrefix("/api/") {
            return URL(string: "\(RFApi.baseURL)\(raw)")
        }
        if raw.hasPrefix("http") {
            let encoded = raw.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? raw
            return URL(string: "\(RFApi.baseURL)/api/music/stream-proxy?url=\(encoded)")
        }
        return URL(string: raw)
    }
}

struct RFPlaylist: Identifiable, Codable {
    let id: String
    var name: String
    var tracks: [RFTrack]
}

struct RFRoomMember: Identifiable, Codable {
    let id: String
    let name: String
    let avatar: String?
    let role: String?
    let dance: String?
    let x: Double?
    let z: Double?
}

struct RFRoomPlayback: Codable {
    let track: RFTrack?
    let isPlaying: Bool?
    let startedAt: Double?
    let positionSec: Double?
    let revision: Int?
}

struct RFRoomChat: Identifiable, Codable {
    let id: String
    let name: String
    let text: String
}

struct RFRoom: Identifiable, Codable {
    let id: String
    let code: String
    let name: String
    let world: String?
    let isPrivate: Bool?
    let locked: Bool?
    let adminId: String?
    let musicianId: String?
    let members: [RFRoomMember]
    let playback: RFRoomPlayback?
    let chat: [RFRoomChat]?
}

// MARK: - API Client

enum RFApi {
    static let baseURL = "https://raeflow.onrender.com"

    static func fetchLatest() async -> [RFTrack] {
        guard let url = URL(string: "\(baseURL)/api/music/latest?fullOnly=1") else { return [] }
        do {
            let (data, _) = try await URLSession.shared.data(from: url)
            struct LatestRes: Codable {
                let fullTracks: [RFTrack]?
                let chartTracks: [RFTrack]?
            }
            let decoded = try JSONDecoder().decode(LatestRes.self, from: data)
            let list = decoded.fullTracks ?? decoded.chartTracks ?? []
            return list
        } catch {
            return []
        }
    }

    static func search(query: String) async -> [RFTrack] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty,
              let encoded = q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let url = URL(string: "\(baseURL)/api/music/search?q=\(encoded)&fullOnly=1") else {
            return []
        }
        do {
            let (data, _) = try await URLSession.shared.data(from: url)
            struct SearchRes: Codable { let tracks: [RFTrack]? }
            let decoded = try JSONDecoder().decode(SearchRes.self, from: data)
            return decoded.tracks ?? []
        } catch {
            return []
        }
    }

    static func recommend(for track: RFTrack, mode: String, skippedIds: [String], recentIds: [String]) async -> [RFTrack] {
        guard let url = URL(string: "\(baseURL)/api/music/recommend") else { return [] }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        struct Body: Codable {
            let track: RFTrack
            let mode: String
            let skippedIds: [String]
            let recentIds: [String]
            let limit: Int
        }
        req.httpBody = try? JSONEncoder().encode(Body(track: track, mode: mode, skippedIds: skippedIds, recentIds: recentIds, limit: 12))
        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            struct RecRes: Codable { let tracks: [RFTrack]? }
            return (try JSONDecoder().decode(RecRes.self, from: data)).tracks ?? []
        } catch {
            return []
        }
    }

    static func fetchRooms() async -> [RFRoom] {
        guard let url = URL(string: "\(baseURL)/api/rooms") else { return [] }
        do {
            let (data, _) = try await URLSession.shared.data(from: url)
            struct RoomsRes: Codable { let rooms: [RFRoom]? }
            return (try JSONDecoder().decode(RoomsRes.self, from: data)).rooms ?? []
        } catch {
            return []
        }
    }

    static func createRoom(name: String, memberId: String, guestName: String) async -> RFRoom? {
        guard let url = URL(string: "\(baseURL)/api/rooms") else { return nil }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = [
            "name": name,
            "memberId": memberId,
            "memberName": guestName,
            "world": "studio",
            "roomType": "friends",
        ]
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            struct CreateRes: Codable { let room: RFRoom? }
            return (try JSONDecoder().decode(CreateRes.self, from: data)).room
        } catch {
            return nil
        }
    }

    static func joinRoom(code: String, memberId: String, guestName: String) async -> RFRoom? {
        guard let url = URL(string: "\(baseURL)/api/rooms/join") else { return nil }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = [
            "code": code.uppercased(),
            "memberId": memberId,
            "memberName": guestName,
        ]
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            struct JoinRes: Codable { let room: RFRoom? }
            return (try JSONDecoder().decode(JoinRes.self, from: data)).room
        } catch {
            return nil
        }
    }

    static func fetchRoomState(roomId: String, memberId: String) async -> RFRoom? {
        guard let url = URL(string: "\(baseURL)/api/rooms/\(roomId)?memberId=\(memberId)") else { return nil }
        do {
            let (data, _) = try await URLSession.shared.data(from: url)
            struct RoomRes: Codable { let room: RFRoom? }
            return (try JSONDecoder().decode(RoomRes.self, from: data)).room
        } catch {
            return nil
        }
    }

    static func sendRoomAction(roomId: String, memberId: String, action: String, payload: [String: Any] = [:]) async {
        guard let url = URL(string: "\(baseURL)/api/rooms/\(roomId)/action") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = ["memberId": memberId, "action": action, "payload": payload]
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        _ = try? await URLSession.shared.data(for: req)
    }
}

// MARK: - Native Audio Engine (AVFoundation + AVAudioEngine + AVAudioUnitEQ + MediaPlayer)

enum SpatialMode: String, CaseIterable, Identifiable {
    case stereo = "Original Stereo"
    case studio = "Studio"
    case concert = "Concert Hall"
    var id: String { rawValue }
}

final class NativeAudioController: ObservableObject {
    static let eqFrequencies: [Float] = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
    static let eqPresets: [String: [Float]] = [
        "Flat": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        "Bass Boost": [6, 5, 4, 2, 0, 0, 0, 1, 2, 2],
        "Vocal": [-2, -2, -1, 1, 4, 5, 4, 2, 0, -1],
        "Acoustic": [3, 2, 1, 0, 1, 2, 3, 2, 2, 1],
        "Night": [2, 1, 0, -1, 0, 0, 1, 1, -1, -2],
    ]

    @Published var currentTrack: RFTrack?
    @Published var queue: [RFTrack] = []
    @Published var queueIndex: Int = 0
    @Published var isPlaying: Bool = false
    @Published var currentTime: Double = 0
    @Published var duration: Double = 0
    @Published var volume: Float = 0.85 {
        didSet {
            avPlayer?.volume = volume
            audioEngine.mainMixerNode.outputVolume = volume
        }
    }
    @Published var eqEnabled: Bool = true {
        didSet { eqNode.bypass = !eqEnabled }
    }
    @Published var eqGains: [Float] = Array(repeating: 0, count: 10) {
        didSet { applyEQ() }
    }
    @Published var preampDb: Float = 0 {
        didSet { eqNode.globalGain = preampDb }
    }
    @Published var spatialMode: SpatialMode = .stereo
    @Published var autoplayMode: String = "similar"
    @Published var likedTracks: [RFTrack] = []
    @Published var recentTracks: [RFTrack] = []
    @Published var playlists: [RFPlaylist] = [
        RFPlaylist(id: "fav-mix", name: "Studio Favorites", tracks: [])
    ]
    @Published var followedArtists: Set<String> = []
    @Published var activeSampleRateHz: Double = AVAudioSession.sharedInstance().sampleRate
    @Published var activeChannelCount: Int = AVAudioSession.sharedInstance().outputNumberOfChannels

    private var avPlayer: AVPlayer?
    private var timeObserver: Any?
    private var endObserver: NSObjectProtocol?
    private var skippedIds: [String] = []

    // Real AVAudioEngine DSP graph (ready for local/decoded PCM & Hi-Res playback)
    private let audioEngine = AVAudioEngine()
    private let eqNode = AVAudioUnitEQ(numberOfBands: 10)
    private let environmentNode = AVAudioEnvironmentNode()

    var onTrackChangedByUser: ((RFTrack) -> Void)?
    var onPlayPauseByUser: ((Bool, Double) -> Void)?

    init() {
        setupEQBands()
        setupAudioEngineGraph()
        setupRemoteCommands()
        observeAudioInterruptions()
    }

    private func setupEQBands() {
        for (i, freq) in Self.eqFrequencies.enumerated() {
            let band = eqNode.bands[i]
            band.filterType = .parametric
            band.frequency = freq
            band.bandwidth = 1.0
            band.gain = 0
            band.bypass = false
        }
    }

    private func setupAudioEngineGraph() {
        audioEngine.attach(eqNode)
        audioEngine.attach(environmentNode)
        audioEngine.connect(eqNode, to: environmentNode, format: nil)
        audioEngine.connect(environmentNode, to: audioEngine.mainMixerNode, format: nil)
    }

    private func applyEQ() {
        for (i, gain) in eqGains.enumerated() where i < eqNode.bands.count {
            eqNode.bands[i].gain = gain
        }
    }

    func applyPreset(_ name: String) {
        if let preset = Self.eqPresets[name] {
            eqGains = preset
        }
    }

    private func setupRemoteCommands() {
        let cmd = MPRemoteCommandCenter.shared()
        cmd.playCommand.addTarget { [weak self] _ in
            self?.resume()
            return .success
        }
        cmd.pauseCommand.addTarget { [weak self] _ in
            self?.pause()
            return .success
        }
        cmd.nextTrackCommand.addTarget { [weak self] _ in
            Task { @MainActor in await self?.next(manual: true) }
            return .success
        }
        cmd.previousTrackCommand.addTarget { [weak self] _ in
            self?.previous()
            return .success
        }
        cmd.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let posEvent = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
            self?.seek(to: posEvent.positionTime)
            return .success
        }
    }

    private func observeAudioInterruptions() {
        NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            guard let info = note.userInfo,
                  let typeRaw = info[AVAudioSessionInterruptionTypeKey] as? UInt,
                  let type = AVAudioSession.InterruptionType(rawValue: typeRaw) else { return }
            if type == .began {
                self?.pause(notifyRoom: false)
            } else if type == .ended,
                      let optsRaw = info[AVAudioSessionInterruptionOptionKey] as? UInt,
                      AVAudioSession.InterruptionOptions(rawValue: optsRaw).contains(.shouldResume) {
                self?.resume(notifyRoom: false)
            }
        }

        NotificationCenter.default.addObserver(
            forName: AVAudioSession.routeChangeNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            guard let reasonRaw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
                  let reason = AVAudioSession.RouteChangeReason(rawValue: reasonRaw) else { return }
            self?.activeSampleRateHz = AVAudioSession.sharedInstance().sampleRate
            self?.activeChannelCount = AVAudioSession.sharedInstance().outputNumberOfChannels
            if reason == .oldDeviceUnavailable {
                self?.pause(notifyRoom: false)
            }
        }
    }

    @MainActor
    func play(track: RFTrack, in list: [RFTrack]? = nil, notifyRoom: Bool = true) {
        let targetQueue = (list?.isEmpty == false) ? list! : [track]
        queue = targetQueue
        queueIndex = targetQueue.firstIndex(where: { $0.id == track.id }) ?? 0
        startCurrentTrack(notifyRoom: notifyRoom)

        if autoplayMode != "stop", targetQueue.count < 8 {
            Task {
                let rec = await RFApi.recommend(
                    for: track,
                    mode: autoplayMode,
                    skippedIds: skippedIds,
                    recentIds: recentTracks.map(\.id)
                )
                await MainActor.run {
                    let existing = Set(self.queue.map(\.id))
                    let additions = rec.filter { !existing.contains($0.id) }
                    if !additions.isEmpty { self.queue.append(contentsOf: additions) }
                }
            }
        }
    }

    @MainActor
    private func startCurrentTrack(notifyRoom: Bool) {
        guard queue.indices.contains(queueIndex) else { return }
        let track = queue[queueIndex]
        currentTrack = track
        recentTracks.removeAll(where: { $0.id == track.id })
        recentTracks.insert(track, at: 0)
        if recentTracks.count > 30 { recentTracks.removeLast() }

        guard let streamURL = track.resolvedStreamURL else {
            isPlaying = false
            return
        }

        if let obs = timeObserver, let oldPlayer = avPlayer {
            oldPlayer.removeTimeObserver(obs)
            timeObserver = nil
        }
        if let endObs = endObserver {
            NotificationCenter.default.removeObserver(endObs)
            endObserver = nil
        }

        let item = AVPlayerItem(url: streamURL)
        let player = AVPlayer(playerItem: item)
        player.volume = volume
        avPlayer = player
        player.play()
        isPlaying = true
        currentTime = 0
        duration = track.duration ?? 180

        if notifyRoom {
            onTrackChangedByUser?(track)
        }

        timeObserver = player.addPeriodicTimeObserver(
            forInterval: CMTime(seconds: 0.5, preferredTimescale: 600),
            queue: .main
        ) { [weak self] time in
            guard let self else { return }
            self.currentTime = time.seconds.isFinite ? time.seconds : 0
            if let dur = item.duration.seconds as Double?, dur.isFinite, dur > 0 {
                self.duration = dur
            }
            self.updateNowPlayingInfo()
        }

        endObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime,
            object: item,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in await self?.next(manual: false) }
        }

        updateNowPlayingInfo()
    }

    func resume(notifyRoom: Bool = true) {
        avPlayer?.play()
        isPlaying = true
        if notifyRoom { onPlayPauseByUser?(true, currentTime) }
        updateNowPlayingInfo()
    }

    func pause(notifyRoom: Bool = true) {
        avPlayer?.pause()
        isPlaying = false
        if notifyRoom { onPlayPauseByUser?(false, currentTime) }
        updateNowPlayingInfo()
    }

    func togglePlay() {
        isPlaying ? pause() : resume()
    }

    func seek(to seconds: Double) {
        let cm = CMTime(seconds: seconds, preferredTimescale: 600)
        avPlayer?.seek(to: cm)
        currentTime = seconds
        updateNowPlayingInfo()
    }

    @MainActor
    func next(manual: Bool = true) async {
        if manual, let id = currentTrack?.id, duration > 20, currentTime < duration * 0.3 {
            skippedIds.append(id)
        }
        if queueIndex + 1 < queue.count {
            queueIndex += 1
            startCurrentTrack(notifyRoom: true)
            return
        }
        guard autoplayMode != "stop", let cur = currentTrack else {
            isPlaying = false
            return
        }
        let fresh = await RFApi.recommend(for: cur, mode: autoplayMode, skippedIds: skippedIds, recentIds: recentTracks.map(\.id))
        let existing = Set(queue.map(\.id))
        let additions = fresh.filter { !existing.contains($0.id) }
        if !additions.isEmpty {
            queue.append(contentsOf: additions)
            queueIndex += 1
            startCurrentTrack(notifyRoom: true)
        } else {
            isPlaying = false
        }
    }

    @MainActor
    func previous() {
        if currentTime > 3 {
            seek(to: 0)
            return
        }
        if queueIndex > 0 {
            queueIndex -= 1
            startCurrentTrack(notifyRoom: true)
        }
    }

    func toggleLike(_ track: RFTrack) {
        if let idx = likedTracks.firstIndex(where: { $0.id == track.id }) {
            likedTracks.remove(at: idx)
        } else {
            likedTracks.insert(track, at: 0)
        }
    }

    func isLiked(_ track: RFTrack) -> Bool {
        likedTracks.contains(where: { $0.id == track.id })
    }

    private func updateNowPlayingInfo() {
        guard let track = currentTrack else { return }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: track.title,
            MPMediaItemPropertyArtist: track.artist,
            MPMediaItemPropertyAlbumTitle: track.album ?? "RaeFlow",
            MPNowPlayingInfoPropertyElapsedPlaybackTime: currentTime,
            MPMediaItemPropertyPlaybackDuration: duration,
            MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? 1.0 : 0.0,
        ]
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }
}

// MARK: - Native In-App Google Sign-In (ASWebAuthenticationSession)

final class NativeGoogleAuthManager: NSObject, ObservableObject, ASWebAuthenticationPresentationContextProviding {
    @Published var isSigningIn = false
    @Published var isSignedIn = false
    @Published var authError: String?

    private var authSession: ASWebAuthenticationSession?

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
            .first(where: { $0.isKeyWindow }) ?? ASPresentationAnchor()
    }

    @MainActor
    func signInWithGoogle() {
        authError = nil
        isSigningIn = true
        let neonAuth = "https://ep-lively-frost-brr31mjb.neonauth.c-6.ap-southeast-1.aws.neon.tech/neondb/auth/sign-in/social"
        let callback = "https://raeflow.onrender.com/api/auth/mobile-callback"
        guard let url = URL(string: "\(neonAuth)?provider=google&callbackURL=\(callback.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? callback)") else {
            isSigningIn = false
            authError = "Invalid sign-in URL."
            return
        }

        let session = ASWebAuthenticationSession(
            url: url,
            callbackURLScheme: "app.musicuniverse.raeflow"
        ) { [weak self] callbackURL, error in
            Task { @MainActor in
                guard let self else { return }
                self.isSigningIn = false
                if let err = error as? ASWebAuthenticationSessionError, err.code == .canceledLogin {
                    self.authError = "Google sign-in was cancelled."
                    return
                }
                if let error {
                    self.authError = error.localizedDescription
                    return
                }
                if callbackURL != nil {
                    self.isSignedIn = true
                }
            }
        }
        session.presentationContextProvider = self
        session.prefersEphemeralWebBrowserSession = false
        authSession = session
        session.start()
    }
}

// MARK: - In-App Update & Content Checker

struct RFUpdateCheckResponse: Codable {
    struct IosDist: Codable {
        let status: String?
        let url: String?
        let notes: String?
    }
    struct ContentManifest: Codable {
        let version: String?
        let notes: String?
        let themeAccent: String?
    }
    let currentAppVersion: String?
    let latestAppVersion: String?
    let appUpdateAvailable: Bool?
    let appReleaseNotes: String?
    let iosDistribution: IosDist?
    let contentUpdateAvailable: Bool?
    let contentManifest: ContentManifest?
}

final class UpdateCheckerManager: ObservableObject {
    @Published var availableUpdate: RFUpdateCheckResponse?
    @Published var showUpdateSheet = false
    @AppStorage("raeflow_auto_content_update") var autoContentUpdate = true
    @AppStorage("raeflow_content_version") var contentVersion = "1.0.0"

    func checkForUpdates() async {
        let appVer = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "1.0.0"
        guard let url = URL(string: "\(RFApi.baseURL)/api/updates/check?platform=ios&appVersion=\(appVer)&contentVersion=\(contentVersion)") else { return }
        do {
            let (data, _) = try await URLSession.shared.data(from: url)
            let decoded = try JSONDecoder().decode(RFUpdateCheckResponse.self, from: data)
            await MainActor.run {
                if decoded.contentUpdateAvailable == true, autoContentUpdate, let newVer = decoded.contentManifest?.version {
                    self.contentVersion = newVer
                }
                if decoded.appUpdateAvailable == true {
                    self.availableUpdate = decoded
                    self.showUpdateSheet = true
                }
            }
        } catch {}
    }
}

// MARK: - Live Room Sync Manager

final class RoomSyncManager: ObservableObject {
    @Published var rooms: [RFRoom] = []
    @Published var activeRoom: RFRoom?
    @Published var guestName: String = "Listener"
    let memberId: String = UUID().uuidString

    private var pollTask: Task<Void, Never>?
    private var lastRevision: Int = -1

    func startLobby() {
        Task {
            let list = await RFApi.fetchRooms()
            await MainActor.run { self.rooms = list }
        }
    }

    func createRoom(name: String, audio: NativeAudioController) {
        Task {
            if let room = await RFApi.createRoom(name: name, memberId: memberId, guestName: guestName) {
                await MainActor.run {
                    self.activeRoom = room
                    self.startPolling(audio: audio)
                }
            }
        }
    }

    func joinRoom(code: String, audio: NativeAudioController) {
        Task {
            if let room = await RFApi.joinRoom(code: code, memberId: memberId, guestName: guestName) {
                await MainActor.run {
                    self.activeRoom = room
                    self.startPolling(audio: audio)
                }
            }
        }
    }

    func leaveRoom() {
        pollTask?.cancel()
        pollTask = nil
        activeRoom = nil
        lastRevision = -1
    }

    var isHostOrDJ: Bool {
        guard let room = activeRoom else { return false }
        return room.adminId == memberId || room.musicianId == memberId
    }

    private func startPolling(audio: NativeAudioController) {
        pollTask?.cancel()
        pollTask = Task {
            while !Task.isCancelled {
                guard let roomId = activeRoom?.id else { break }
                if let updated = await RFApi.fetchRoomState(roomId: roomId, memberId: memberId) {
                    await MainActor.run {
                        self.activeRoom = updated
                        if let pb = updated.playback, !self.isHostOrDJ {
                            let rev = pb.revision ?? 0
                            if rev > self.lastRevision, let track = pb.track {
                                self.lastRevision = rev
                                if track.id != audio.currentTrack?.id {
                                    audio.play(track: track, notifyRoom: false)
                                }
                                if pb.isPlaying == true && !audio.isPlaying {
                                    audio.resume(notifyRoom: false)
                                } else if pb.isPlaying == false && audio.isPlaying {
                                    audio.pause(notifyRoom: false)
                                }
                            }
                        }
                    }
                }
                try? await Task.sleep(nanoseconds: 2_000_000_000)
            }
        }
    }
}

// MARK: - 3D SceneKit Studio Stage (Lazy-Loaded)

struct StudioStage3DView: UIViewRepresentable {
    let members: [RFRoomMember]
    let isPlaying: Bool
    let reduceMotion: Bool

    func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        view.backgroundColor = UIColor(red: 0.024, green: 0.027, blue: 0.059, alpha: 1.0)
        view.allowsCameraControl = true
        view.autoenablesDefaultLighting = true
        view.antialiasingMode = .multisampling2X

        let scene = SCNScene()
        let cameraNode = SCNNode()
        cameraNode.camera = SCNCamera()
        cameraNode.position = SCNVector3(0, 2.6, 6.2)
        cameraNode.look(at: SCNVector3(0, 0.4, 0))
        scene.rootNode.addChildNode(cameraNode)

        // Studio floor & central glowing vinyl pedestal
        let floor = SCNNode(geometry: SCNCylinder(radius: 3.5, height: 0.12))
        floor.geometry?.firstMaterial?.diffuse.contents = UIColor(red: 0.08, green: 0.07, blue: 0.14, alpha: 1.0)
        scene.rootNode.addChildNode(floor)

        let vinyl = SCNNode(geometry: SCNCylinder(radius: 1.1, height: 0.06))
        vinyl.position = SCNVector3(0, 0.16, 0)
        vinyl.geometry?.firstMaterial?.diffuse.contents = UIColor(red: 0.86, green: 0.71, blue: 0.91, alpha: 1.0)
        vinyl.name = "vinyl"
        scene.rootNode.addChildNode(vinyl)

        view.scene = scene
        return view
    }

    func updateUIView(_ uiView: SCNView, context: Context) {
        guard let scene = uiView.scene else { return }
        if let vinyl = scene.rootNode.childNode(withName: "vinyl", recursively: false) {
            if isPlaying && !reduceMotion {
                if vinyl.action(forKey: "spin") == nil {
                    vinyl.runAction(.repeatForever(.rotateBy(x: 0, y: .pi * 2, z: 0, duration: 8)), forKey: "spin")
                }
            } else {
                vinyl.removeAction(forKey: "spin")
            }
        }
        scene.rootNode.childNodes.filter { $0.name?.hasPrefix("avatar-") == true }.forEach { $0.removeFromParentNode() }
        for (i, m) in members.prefix(12).enumerated() {
            let angle = (Float(i) / Float(max(members.count, 1))) * .pi * 2
            let node = SCNNode(geometry: SCNCapsule(capRadius: 0.22, height: 0.85))
            node.name = "avatar-\(m.id)"
            node.position = SCNVector3(cos(angle) * 2.1, 0.55, sin(angle) * 2.1)
            node.geometry?.firstMaterial?.diffuse.contents = UIColor(red: 0.55, green: 0.36, blue: 0.96, alpha: 1.0)
            scene.rootNode.addChildNode(node)
        }
    }
}

// MARK: - Main SwiftUI App

@main
struct RaeFlowApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate
    @StateObject private var audio = NativeAudioController()
    @StateObject private var roomSync = RoomSyncManager()

    var body: some Scene {
        WindowGroup {
            MainStudioRootView()
                .environmentObject(audio)
                .environmentObject(roomSync)
                .preferredColorScheme(.dark)
        }
    }
}

struct MainStudioRootView: View {
    @EnvironmentObject var audio: NativeAudioController
    @EnvironmentObject var roomSync: RoomSyncManager
    @Environment(\.horizontalSizeClass) var hSize

    @StateObject private var updater = UpdateCheckerManager()
    @State private var tab: Int = 0
    @State private var homeTracks: [RFTrack] = []
    @State private var showFullPlayer = false
    @State private var showQueueSheet = false
    @State private var showEQSheet = false

    var body: some View {
        HStack(spacing: 0) {
            // Left-side Queue on iPad
            if hSize == .regular {
                QueueSidebarView()
                    .frame(width: 290)
                    .background(Color(red: 0.04, green: 0.045, blue: 0.09))
                Divider().background(Color.white.opacity(0.08))
            }

            ZStack(alignment: .bottom) {
                TabView(selection: $tab) {
                    HomeStudioView(tracks: homeTracks)
                        .tabItem { Label("Home", systemImage: "house.fill") }
                        .tag(0)

                    SearchStudioView()
                        .tabItem { Label("Search", systemImage: "magnifyingglass") }
                        .tag(1)

                    LiveRoomsStudioView()
                        .tabItem { Label("Rooms", systemImage: "dot.radiowaves.left.and.right") }
                        .tag(2)

                    LibraryStudioView()
                        .tabItem { Label("Library", systemImage: "music.note.list") }
                        .tag(3)
                }
                .tint(Color(red: 0.86, green: 0.71, blue: 0.91))

                if let track = audio.currentTrack {
                    MiniPlayerBar(track: track) {
                        showFullPlayer = true
                    }
                    .padding(.bottom, 54)
                    .padding(.horizontal, 10)
                }
            }
        }
        .background(Color(red: 0.024, green: 0.027, blue: 0.059).ignoresSafeArea())
        .task {
            // Immediate UI mount; asynchronous background catalog fetch & update check
            Task { await updater.checkForUpdates() }
            homeTracks = await RFApi.fetchLatest()
            audio.onTrackChangedByUser = { track in
                if roomSync.isHostOrDJ, let rid = roomSync.activeRoom?.id {
                    Task {
                        let data = try? JSONEncoder().encode(track)
                        let dict = (data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]) ?? [:]
                        await RFApi.sendRoomAction(roomId: rid, memberId: roomSync.memberId, action: "play_track", payload: ["track": dict, "positionSec": 0])
                    }
                }
            }
            audio.onPlayPauseByUser = { playing, pos in
                if roomSync.isHostOrDJ, let rid = roomSync.activeRoom?.id {
                    Task {
                        await RFApi.sendRoomAction(roomId: rid, memberId: roomSync.memberId, action: playing ? "play" : "pause", payload: ["positionSec": pos])
                    }
                }
            }
        }
        .fullScreenCover(isPresented: $showFullPlayer) {
            FullPlayerStudioView(showEQ: $showEQSheet, showQueue: $showQueueSheet)
        }
        .sheet(isPresented: $showEQSheet) {
            EQAndSpatialView()
        }
        .sheet(isPresented: $showQueueSheet) {
            NavigationStack {
                QueueSidebarView()
                    .navigationTitle("Queue & Up Next")
                    .navigationBarTitleDisplayMode(.inline)
            }
        }
        .sheet(isPresented: $updater.showUpdateSheet) {
            if let upd = updater.availableUpdate {
                VStack(spacing: 16) {
                    Text("RAEFLOW").font(.caption.bold()).tracking(2).foregroundStyle(Color(red: 0.86, green: 0.71, blue: 0.91))
                    Text("Update Available").font(.title2.bold())
                    Text("\(upd.currentAppVersion ?? "1.0.0") → \(upd.latestAppVersion ?? "1.1.0")")
                        .font(.subheadline.bold())
                        .padding(.horizontal, 14).padding(.vertical, 6)
                        .background(Color.purple.opacity(0.2), in: Capsule())
                    if let notes = upd.appReleaseNotes, !notes.isEmpty {
                        Text(notes).font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center)
                    }
                    if let urlStr = upd.iosDistribution?.url, let url = URL(string: urlStr), !urlStr.isEmpty {
                        Link("Update via Apple Distribution", destination: url)
                            .buttonStyle(.borderedProminent)
                    } else {
                        Text("Updates are distributed via TestFlight or the App Store.")
                            .font(.caption).foregroundStyle(.secondary).multilineTextAlignment(.center)
                    }
                    Toggle("Automatic Content Updates", isOn: $updater.autoContentUpdate)
                        .padding(.top, 8)
                    Button("Later") { updater.showUpdateSheet = false }
                        .buttonStyle(.bordered)
                }
                .padding(24)
            }
        }
    }
}

// MARK: - Home, Search, Rooms, Library, Player, EQ Views

struct HomeStudioView: View {
    @EnvironmentObject var audio: NativeAudioController
    @StateObject private var googleAuth = NativeGoogleAuthManager()
    let tracks: [RFTrack]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if let err = googleAuth.authError {
                        Text(err)
                            .font(.caption)
                            .foregroundStyle(.orange)
                            .padding(.horizontal)
                    }
                    Text("Listen to what moves you")
                        .font(.title2.bold())
                        .padding(.horizontal)

                    if tracks.isEmpty {
                        ProgressView("Loading Hi-Fi catalog...")
                            .frame(maxWidth: .infinity, minHeight: 140)
                    } else {
                        LazyVStack(spacing: 10) {
                            ForEach(tracks) { track in
                                TrackRowCard(track: track) {
                                    audio.play(track: track, in: tracks)
                                }
                            }
                        }
                        .padding(.horizontal)
                    }
                }
                .padding(.bottom, 90)
            }
            .background(Color(red: 0.024, green: 0.027, blue: 0.059))
            .navigationTitle("RaeFlow")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        if !googleAuth.isSignedIn { googleAuth.signInWithGoogle() }
                    } label: {
                        if googleAuth.isSigningIn {
                            ProgressView()
                        } else {
                            Label(googleAuth.isSignedIn ? "Signed In" : "Google", systemImage: googleAuth.isSignedIn ? "checkmark.circle.fill" : "person.crop.circle")
                        }
                    }
                }
            }
        }
    }
}

struct SearchStudioView: View {
    @EnvironmentObject var audio: NativeAudioController
    @State private var query = ""
    @State private var results: [RFTrack] = []
    @State private var searching = false

    let prompts = ["Morning", "Romantic Hindi songs", "Soft piano", "Arijit Singh", "90s music", "Relaxing night music"]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(prompts, id: \.self) { p in
                                Button(p) { query = p }
                                    .buttonStyle(.bordered)
                                    .tint(Color(red: 0.86, green: 0.71, blue: 0.91))
                            }
                        }
                        .padding(.horizontal)
                    }

                    if searching {
                        ProgressView().frame(maxWidth: .infinity, minHeight: 100)
                    } else {
                        LazyVStack(spacing: 10) {
                            ForEach(results) { track in
                                TrackRowCard(track: track) {
                                    audio.play(track: track, in: results)
                                }
                            }
                        }
                        .padding(.horizontal)
                    }
                }
                .padding(.bottom, 90)
            }
            .background(Color(red: 0.024, green: 0.027, blue: 0.059))
            .navigationTitle("Universal Search")
            .searchable(text: $query, prompt: "Song, artist, mood, language...")
            .onChange(of: query) { newVal in
                Task {
                    try? await Task.sleep(nanoseconds: 250_000_000)
                    guard newVal == query, !newVal.trimmingCharacters(in: .whitespaces).isEmpty else { return }
                    searching = true
                    results = await RFApi.search(query: newVal)
                    searching = false
                }
            }
        }
    }
}

struct LiveRoomsStudioView: View {
    @EnvironmentObject var audio: NativeAudioController
    @EnvironmentObject var roomSync: RoomSyncManager
    @Environment(\.accessibilityReduceMotion) var reduceMotion
    @State private var roomName = ""
    @State private var joinCode = ""
    @State private var load3D = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    if let room = roomSync.activeRoom {
                        VStack(alignment: .leading, spacing: 12) {
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(room.name).font(.title3.bold())
                                    Text("Code: \(room.code) • \(room.members.count) listeners")
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                                Spacer()
                                Button("Leave") { roomSync.leaveRoom() }
                                    .buttonStyle(.bordered)
                            }

                            if load3D {
                                StudioStage3DView(
                                    members: room.members,
                                    isPlaying: audio.isPlaying,
                                    reduceMotion: reduceMotion
                                )
                                .frame(height: 240)
                                .clipShape(RoundedRectangle(cornerRadius: 18))
                            }

                            if roomSync.isHostOrDJ {
                                HStack {
                                    Button(audio.isPlaying ? "Pause All" : "Play All") { audio.togglePlay() }
                                        .buttonStyle(.borderedProminent)
                                    Button("Next Track") { Task { await audio.next() } }
                                        .buttonStyle(.bordered)
                                }
                            }
                        }
                        .padding()
                        .onAppear {
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { load3D = true }
                        }
                    } else {
                        VStack(spacing: 12) {
                            TextField("Display Name", text: $roomSync.guestName)
                                .textFieldStyle(.roundedBorder)
                            HStack {
                                TextField("New Room Name", text: $roomName)
                                    .textFieldStyle(.roundedBorder)
                                Button("Create") {
                                    roomSync.createRoom(name: roomName.isEmpty ? "Studio Session" : roomName, audio: audio)
                                }
                                .buttonStyle(.borderedProminent)
                            }
                            HStack {
                                TextField("Room Code", text: $joinCode)
                                    .textFieldStyle(.roundedBorder)
                                Button("Join") {
                                    roomSync.joinRoom(code: joinCode, audio: audio)
                                }
                                .buttonStyle(.bordered)
                            }
                        }
                        .padding()
                        .onAppear { roomSync.startLobby() }
                    }
                }
                .padding(.bottom, 90)
            }
            .background(Color(red: 0.024, green: 0.027, blue: 0.059))
            .navigationTitle("Live Rooms")
        }
    }
}

struct LibraryStudioView: View {
    @EnvironmentObject var audio: NativeAudioController

    var body: some View {
        NavigationStack {
            List {
                Section("Liked Songs (\(audio.likedTracks.count))") {
                    ForEach(audio.likedTracks) { t in
                        TrackRowCard(track: t) { audio.play(track: t, in: audio.likedTracks) }
                    }
                }
                Section("Recently Played (\(audio.recentTracks.count))") {
                    ForEach(audio.recentTracks) { t in
                        TrackRowCard(track: t) { audio.play(track: t, in: audio.recentTracks) }
                    }
                }
            }
            .navigationTitle("Library")
        }
    }
}

struct MiniPlayerBar: View {
    @EnvironmentObject var audio: NativeAudioController
    let track: RFTrack
    let onExpand: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            AsyncImage(url: track.displayCover) { img in
                img.resizable().scaledToFill()
            } placeholder: {
                Color.purple.opacity(0.25)
            }
            .frame(width: 42, height: 42)
            .clipShape(RoundedRectangle(cornerRadius: 8))

            VStack(alignment: .leading, spacing: 2) {
                Text(track.title).font(.subheadline.bold()).lineLimit(1)
                Text(track.artist).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer()
            Button { audio.togglePlay() } label: {
                Image(systemName: audio.isPlaying ? "pause.fill" : "play.fill")
                    .font(.title3)
            }
            Button { Task { await audio.next() } } label: {
                Image(systemName: "forward.fill")
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 16))
        .onTapGesture(perform: onExpand)
    }
}

struct FullPlayerStudioView: View {
    @EnvironmentObject var audio: NativeAudioController
    @Environment(\.dismiss) var dismiss
    @Environment(\.accessibilityReduceMotion) var reduceMotion
    @Binding var showEQ: Bool
    @Binding var showQueue: Bool
    @State private var spinDeg: Double = 0

    var body: some View {
        VStack(spacing: 18) {
            HStack {
                Button { dismiss() } label: { Image(systemName: "chevron.down").font(.title3) }
                Spacer()
                Text(audio.currentTrack?.qualityLabel ?? "Audio Stream")
                    .font(.caption.monospaced())
                    .foregroundStyle(Color(red: 0.91, green: 0.78, blue: 0.54))
                Spacer()
                Button { showQueue = true } label: { Image(systemName: "list.bullet") }
            }
            .padding(.horizontal)

            Spacer()

            if let track = audio.currentTrack {
                ZStack {
                    Circle()
                        .fill(RadialGradient(colors: [Color(red: 0.86, green: 0.71, blue: 0.91), Color(red: 0.06, green: 0.06, blue: 0.12)], center: .center, startRadius: 12, endRadius: 140))
                        .frame(width: 240, height: 240)
                    AsyncImage(url: track.displayCover) { img in
                        img.resizable().scaledToFill()
                    } placeholder: {
                        Color.purple.opacity(0.3)
                    }
                    .frame(width: 130, height: 130)
                    .clipShape(Circle())
                }
                .rotationEffect(.degrees(spinDeg))
                .onAppear {
                    if audio.isPlaying && !reduceMotion {
                        withAnimation(.linear(duration: 10).repeatForever(autoreverses: false)) {
                            spinDeg = 360
                        }
                    }
                }

                VStack(spacing: 4) {
                    Text(track.title).font(.title2.bold()).lineLimit(1)
                    Text(track.artist).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                }
                .padding(.horizontal)

                Slider(value: Binding(
                    get: { audio.currentTime },
                    set: { audio.seek(to: $0) }
                ), in: 0...max(audio.duration, 1))
                .tint(Color(red: 0.86, green: 0.71, blue: 0.91))
                .padding(.horizontal, 24)

                HStack(spacing: 32) {
                    Button { audio.previous() } label: { Image(systemName: "backward.end.fill").font(.title2) }
                    Button { audio.togglePlay() } label: {
                        Image(systemName: audio.isPlaying ? "pause.circle.fill" : "play.circle.fill")
                            .font(.system(size: 60))
                            .foregroundStyle(Color(red: 0.86, green: 0.71, blue: 0.91))
                    }
                    Button { Task { await audio.next() } } label: { Image(systemName: "forward.end.fill").font(.title2) }
                }

                HStack(spacing: 24) {
                    Button { audio.toggleLike(track) } label: {
                        Label("Like", systemImage: audio.isLiked(track) ? "heart.fill" : "heart")
                    }
                    Button { showEQ = true } label: {
                        Label("EQ & Spatial", systemImage: "slider.vertical.3")
                    }
                    Button { showQueue = true } label: {
                        Label("Queue", systemImage: "list.bullet")
                    }
                }
                .font(.caption)
                .padding(.top, 8)
            }
            Spacer()
        }
        .padding(.vertical)
        .background(Color(red: 0.024, green: 0.027, blue: 0.059).ignoresSafeArea())
    }
}

struct EQAndSpatialView: View {
    @EnvironmentObject var audio: NativeAudioController

    var body: some View {
        NavigationStack {
            Form {
                Section("Capabilities (Measured)") {
                    LabeledContent("Output Sample Rate", value: "\(Int(audio.activeSampleRateHz / 1000)) kHz")
                    LabeledContent("Channels", value: "\(audio.activeChannelCount)")
                    LabeledContent("Source", value: audio.currentTrack?.qualityLabel ?? "Stream")
                }
                Section("10-Band Studio EQ") {
                    Toggle("Enable EQ", isOn: $audio.eqEnabled)
                    Picker("Spatial Mode", selection: $audio.spatialMode) {
                        ForEach(SpatialMode.allCases) { mode in
                            Text(mode.rawValue).tag(mode)
                        }
                    }
                    HStack {
                        ForEach(Array(NativeAudioController.eqPresets.keys.sorted()), id: \.self) { name in
                            Button(name) { audio.applyPreset(name) }
                                .buttonStyle(.bordered)
                                .font(.caption2)
                        }
                    }
                    ForEach(0..<10, id: \.self) { idx in
                        HStack {
                            Text("\(Int(NativeAudioController.eqFrequencies[idx])) Hz")
                                .font(.caption.monospaced())
                                .frame(width: 66, alignment: .leading)
                            Slider(value: $audio.eqGains[idx], in: -12...12, step: 0.5)
                            Text("\(audio.eqGains[idx], specifier: "%.1f") dB")
                                .font(.caption2.monospaced())
                                .frame(width: 52, alignment: .trailing)
                        }
                    }
                }
            }
            .navigationTitle("Sound Lab")
        }
    }
}

struct QueueSidebarView: View {
    @EnvironmentObject var audio: NativeAudioController

    var body: some View {
        List {
            if let cur = audio.currentTrack {
                Section("Now Playing") {
                    TrackRowCard(track: cur) {}
                }
            }
            Section("Up Next") {
                ForEach(Array(audio.queue.enumerated()), id: \.element.id) { idx, t in
                    if idx > audio.queueIndex {
                        TrackRowCard(track: t) {
                            audio.play(track: t, in: audio.queue)
                        }
                    }
                }
            }
        }
    }
}

struct TrackRowCard: View {
    let track: RFTrack
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: 12) {
                AsyncImage(url: track.displayCover) { img in
                    img.resizable().scaledToFill()
                } placeholder: {
                    RoundedRectangle(cornerRadius: 8).fill(Color.purple.opacity(0.2))
                }
                .frame(width: 48, height: 48)
                .clipShape(RoundedRectangle(cornerRadius: 8))

                VStack(alignment: .leading, spacing: 3) {
                    Text(track.title).font(.subheadline.weight(.semibold)).foregroundStyle(.white).lineLimit(1)
                    Text(track.artist).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer()
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
