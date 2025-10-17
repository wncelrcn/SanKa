/**
 * Audio Player Utility
 * Handles audio playback with environment detection
 */

import { logger } from './logger';

/**
 * Audio player interface
 */
export interface AudioPlayer {
  play(audioUri: string): Promise<void>;
  stop(): Promise<void>;
  isPlaying(): boolean;
  playStream(stream: ReadableStream<Uint8Array>): Promise<void>;
}

/**
 * Browser audio player implementation using Web Audio API
 */
class BrowserAudioPlayer implements AudioPlayer {
  private audio: HTMLAudioElement | null = null;
  private audioContext: AudioContext | null = null;
  private playing = false;
  
  constructor() {
    // Initialize AudioContext if available
    if (typeof window !== 'undefined' && window.AudioContext) {
      try {
        this.audioContext = new window.AudioContext();
      } catch (error) {
        logger.warn('Could not initialize AudioContext', error);
      }
    }
  }
  
  /**
   * Play audio from URI
   * @param audioUri - Audio data URI or URL
   */
  async play(audioUri: string): Promise<void> {
    try {
      // Stop any existing playback
      await this.stop();
      
      // Create new audio element
      this.audio = new Audio(audioUri);
      this.playing = true;
      
      return new Promise<void>((resolve, reject) => {
        if (!this.audio) {
          this.playing = false;
          reject(new Error("Audio player not initialized"));
          return;
        }
        
        // Set up event listeners
        this.audio.onended = () => {
          this.playing = false;
          logger.info("Audio playback completed");
          resolve();
        };
        
        this.audio.onerror = (error) => {
          this.playing = false;
          logger.error("Audio playback error:", error);
          reject(error);
        };
        
        // Start playback
        this.audio.play().catch((error) => {
          this.playing = false;
          logger.error("Error starting audio playback:", error);
          reject(error);
        });
      });
    } catch (error) {
      this.playing = false;
      logger.error("Error in audio playback:", error);
      throw error;
    }
  }
  
  /**
   * Play audio from a stream
   * @param stream - ReadableStream of audio data
   */
  async playStream(stream: ReadableStream<Uint8Array>): Promise<void> {
    try {
      if (!this.audioContext) {
        throw new Error("AudioContext not available");
      }
      
      await this.stop();
      this.playing = true;
      
      const reader = stream.getReader();
      
      // Create a source buffer
      const buffers: Uint8Array[] = [];
      
      // Read all chunks from the stream
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) buffers.push(value);
      }
      
      // Concatenate all buffers
      const totalLength = buffers.reduce((acc, buf) => acc + buf.length, 0);
      const concatenatedBuffer = new Uint8Array(totalLength);
      let offset = 0;
      
      for (const buffer of buffers) {
        concatenatedBuffer.set(buffer, offset);
        offset += buffer.length;
      }
      
      // Decode the audio data
      const audioBuffer = await this.audioContext.decodeAudioData(concatenatedBuffer.buffer);
      
      // Create a source and play it
      const source = this.audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.audioContext.destination);
      
      return new Promise<void>((resolve) => {
        source.onended = () => {
          this.playing = false;
          logger.info("Stream playback completed");
          resolve();
        };
        
        source.start(0);
      });
    } catch (error) {
      this.playing = false;
      logger.error("Error playing audio stream:", error);
      throw error;
    }
  }
  
  /**
   * Stop current playback
   */
  async stop(): Promise<void> {
    if (this.audio) {
      try {
        await this.audio.pause();
        this.audio.currentTime = 0;
      } catch (error) {
        logger.error("Error stopping audio:", error);
      }
      this.audio = null;
    }
    this.playing = false;
  }
  
  /**
   * Check if audio is currently playing
   */
  isPlaying(): boolean {
    return this.playing;
  }
}

/**
 * Node.js audio player implementation
 */
class NodeAudioPlayer implements AudioPlayer {
  private childProcess: any = null;
  private playing = false;
  
  /**
   * Play audio from URI or file path
   * @param audioUri - Audio data URI or file path
   */
  async play(audioUri: string): Promise<void> {
    try {
      // Stop any existing playback
      await this.stop();
      
      // Import dynamically to avoid issues in browser environment
      let spawn;
      try {
        const { spawn: importedSpawn } = await import('child_process');
        spawn = importedSpawn;
      } catch (error) {
        logger.error("Could not import child_process", error);
        return;
      }
      
      // Handle data URIs
      if (audioUri.startsWith('data:audio')) {
        logger.info("Data URI detected, converting to temporary file...");
        // Implementation would depend on Node.js file system and Buffer capabilities
        // This is a simplified version - in production code, you would save to a temp file
        try {
          const fs = await import('fs');
          const os = await import('os');
          const path = await import('path');
          
          const base64Data = audioUri.split(',')[1];
          const buffer = Buffer.from(base64Data, 'base64');
          
          const tempFile = path.join(os.tmpdir(), `audio-${Date.now()}.mp3`);
          fs.writeFileSync(tempFile, buffer);
          
          audioUri = tempFile;
        } catch (error) {
          logger.error("Failed to convert data URI to file", error);
          return;
        }
      }
      
      // Try to detect platform and use appropriate player
      const platform = process.platform;
      let command: string;
      let args: string[] = [];
      
      if (platform === 'darwin') {
        command = 'afplay';
        args = [audioUri];
      } else if (platform === 'win32') {
        command = 'powershell';
        args = [
          '-c',
          `(New-Object System.Media.SoundPlayer "${audioUri}").PlaySync();`
        ];
      } else {
        // Linux and others
        command = 'play';
        args = [audioUri];
      }
      
      this.playing = true;
      
      return new Promise<void>((resolve, reject) => {
        this.childProcess = spawn(command, args);
        
        this.childProcess.on('close', (code: number) => {
          this.playing = false;
          if (code === 0) {
            logger.info("Audio playback completed");
            resolve();
          } else {
            logger.error(`Audio playback process exited with code ${code}`);
            reject(new Error(`Audio playback failed with code ${code}`));
          }
          this.childProcess = null;
        });
        
        this.childProcess.on('error', (error: Error) => {
          this.playing = false;
          logger.error("Audio playback process error:", error);
          reject(error);
          this.childProcess = null;
        });
      });
    } catch (error) {
      this.playing = false;
      logger.error("Error in Node audio playback:", error);
      throw error;
    }
  }
  
  /**
   * Play audio from a stream
   * @param stream - ReadableStream of audio data
   */
  async playStream(stream: ReadableStream<Uint8Array>): Promise<void> {
    try {
      // For Node.js, we need to convert the ReadableStream to a temp file or pipe to player
      const reader = stream.getReader();
      
      // Read all chunks from the stream
      const chunks: Uint8Array[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
      
      // Concatenate chunks
      const allChunks = new Uint8Array(chunks.reduce((acc, chunk) => acc + chunk.length, 0));
      let offset = 0;
      for (const chunk of chunks) {
        allChunks.set(chunk, offset);
        offset += chunk.length;
      }
      
      // Create a temporary file
      try {
        const fs = await import('fs');
        const os = await import('os');
        const path = await import('path');
        
        const tempFile = path.join(os.tmpdir(), `stream-${Date.now()}.mp3`);
        fs.writeFileSync(tempFile, Buffer.from(allChunks));
        
        // Play the temporary file
        await this.play(tempFile);
        
        // Clean up
        try {
          fs.unlinkSync(tempFile);
        } catch (error) {
          logger.warn("Failed to delete temporary audio file", error);
        }
      } catch (error) {
        logger.error("Failed to play stream", error);
        throw error;
      }
    } catch (error) {
      this.playing = false;
      logger.error("Error playing audio stream:", error);
      throw error;
    }
  }
  
  /**
   * Stop current playback
   */
  async stop(): Promise<void> {
    if (this.childProcess) {
      try {
        this.childProcess.kill();
      } catch (error) {
        logger.error("Error stopping audio process:", error);
      }
      this.childProcess = null;
    }
    this.playing = false;
  }
  
  /**
   * Check if audio is currently playing
   */
  isPlaying(): boolean {
    return this.playing;
  }
}

/**
 * Create appropriate audio player based on environment
 */
function createAudioPlayer(): AudioPlayer {
  if (typeof window !== 'undefined' && window.Audio) {
    logger.info("Creating browser audio player");
    return new BrowserAudioPlayer();
  } else if (typeof process !== 'undefined' && process.version) {
    logger.info("Creating Node.js audio player");
    return new NodeAudioPlayer();
  } else {
    logger.warn("Unknown environment, creating fallback audio player");
    return {
      play: async () => { 
        logger.warn("Audio playback not supported in current environment"); 
      },
      stop: async () => {},
      isPlaying: () => false,
      playStream: async () => {
        logger.warn("Stream playback not supported in current environment"); 
      }
    };
  }
}

// Create singleton audio player instance
const audioPlayer: AudioPlayer = createAudioPlayer();

export default audioPlayer;