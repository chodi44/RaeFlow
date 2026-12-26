package app.musicuniverse.raeflow;

import android.content.ComponentName;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;

@CapacitorPlugin(name = "NativeMediaPlayer")
public class NativeMediaPlayerPlugin extends Plugin {
    private MediaController controller = null;
    private ListenableFuture<MediaController> controllerFuture = null;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable progressTicker = new Runnable() {
        @Override
        public void run() {
            emitPlaybackState();
            if (controller != null && controller.isPlaying()) {
                mainHandler.postDelayed(this, 500);
            }
        }
    };

    @Override
    public void load() {
        super.load();
        RaeFlowPlaybackService.remoteActionListener = new RaeFlowPlaybackService.RemoteActionListener() {
            @Override
            public void onRemoteNext() {
                mainHandler.post(() -> notifyListeners("remoteNext", new JSObject()));
            }

            @Override
            public void onRemotePrevious() {
                mainHandler.post(() -> notifyListeners("remotePrev", new JSObject()));
            }
        };
        ensureController(null);
    }

    private void ensureController(Runnable onReady) {
        if (controller != null) {
            if (onReady != null) onReady.run();
            return;
        }
        if (controllerFuture == null) {
            SessionToken token = new SessionToken(
                getContext(),
                new ComponentName(getContext(), RaeFlowPlaybackService.class)
            );
            controllerFuture = new MediaController.Builder(getContext(), token).buildAsync();
        }
        controllerFuture.addListener(() -> {
            try {
                if (controller == null) {
                    controller = controllerFuture.get();
                    attachPlayerListener(controller);
                }
                if (onReady != null) onReady.run();
            } catch (Exception ignored) {
            }
        }, ContextCompat.getMainExecutor(getContext()));
    }

    private void attachPlayerListener(MediaController mc) {
        mc.addListener(new Player.Listener() {
            @Override
            public void onIsPlayingChanged(boolean isPlaying) {
                emitPlaybackState();
                mainHandler.removeCallbacks(progressTicker);
                if (isPlaying) mainHandler.postDelayed(progressTicker, 500);
            }

            @Override
            public void onPlaybackStateChanged(int playbackState) {
                emitPlaybackState();
                if (playbackState == Player.STATE_ENDED) {
                    notifyListeners("trackEnded", new JSObject());
                }
            }

            @Override
            public void onPlayerError(@NonNull PlaybackException error) {
                JSObject err = new JSObject();
                err.put("message", error.getMessage() != null ? error.getMessage() : "Playback error");
                notifyListeners("playbackError", err);
            }
        });
    }

    private void emitPlaybackState() {
        if (controller == null) return;
        JSObject data = new JSObject();
        data.put("isPlaying", controller.isPlaying());
        long posMs = Math.max(0, controller.getCurrentPosition());
        long durMs = Math.max(0, controller.getDuration());
        data.put("currentTime", posMs / 1000.0);
        if (durMs > 0 && durMs < 86400000L) {
            data.put("duration", durMs / 1000.0);
        }
        notifyListeners("playbackState", data);
    }

    @PluginMethod
    public void playTrack(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.isEmpty()) {
            call.reject("Missing track URL");
            return;
        }
        String title = call.getString("title", "Unknown Title");
        String artist = call.getString("artist", "Unknown Artist");
        String album = call.getString("album", "RaeFlow");
        String cover = call.getString("cover", "");
        double seekSec = call.getDouble("seekSec", 0.0);
        boolean autoPlay = call.getBoolean("autoPlay", true);

        mainHandler.post(() -> ensureController(() -> {
            MediaMetadata.Builder meta = new MediaMetadata.Builder()
                .setTitle(title)
                .setArtist(artist)
                .setAlbumTitle(album);
            if (cover != null && cover.startsWith("http")) {
                meta.setArtworkUri(Uri.parse(cover));
            }
            MediaItem item = new MediaItem.Builder()
                .setUri(Uri.parse(url))
                .setMediaMetadata(meta.build())
                .build();
            controller.setMediaItem(item);
            controller.prepare();
            if (seekSec > 0) controller.seekTo((long) (seekSec * 1000));
            controller.setPlayWhenReady(autoPlay);
            if (autoPlay) controller.play();
            call.resolve();
        }));
    }

    @PluginMethod
    public void play(PluginCall call) {
        mainHandler.post(() -> ensureController(() -> {
            controller.play();
            call.resolve();
        }));
    }

    @PluginMethod
    public void pause(PluginCall call) {
        mainHandler.post(() -> ensureController(() -> {
            controller.pause();
            call.resolve();
        }));
    }

    @PluginMethod
    public void seekTo(PluginCall call) {
        double seconds = call.getDouble("seconds", 0.0);
        mainHandler.post(() -> ensureController(() -> {
            controller.seekTo((long) Math.max(0, seconds * 1000));
            emitPlaybackState();
            call.resolve();
        }));
    }

    @PluginMethod
    public void setVolume(PluginCall call) {
        double volume = call.getDouble("volume", 1.0);
        mainHandler.post(() -> ensureController(() -> {
            controller.setVolume((float) Math.max(0.0, Math.min(1.0, volume)));
            call.resolve();
        }));
    }

    @PluginMethod
    public void setPlaybackSpeed(PluginCall call) {
        double speed = call.getDouble("speed", 1.0);
        mainHandler.post(() -> ensureController(() -> {
            controller.setPlaybackSpeed((float) Math.max(0.25, Math.min(2.0, speed)));
            call.resolve();
        }));
    }

    @Override
    protected void handleOnDestroy() {
        mainHandler.removeCallbacks(progressTicker);
        RaeFlowPlaybackService.remoteActionListener = null;
        if (controllerFuture != null) {
            MediaController.releaseFuture(controllerFuture);
        }
        super.handleOnDestroy();
    }
}
