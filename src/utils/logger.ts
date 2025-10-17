/**
 * Logger Utility
 * Provides consistent logging functionality throughout the application
 */

/**
 * Log levels enum
 */
enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3
}

/**
 * Current logging level from environment or default
 */
let currentLogLevel = LogLevel.INFO;

// Set log level from environment if available
if (typeof process !== 'undefined' && process.env && process.env.LOG_LEVEL) {
  const envLevel = process.env.LOG_LEVEL.toLowerCase();
  if (envLevel === 'debug') currentLogLevel = LogLevel.DEBUG;
  if (envLevel === 'info') currentLogLevel = LogLevel.INFO;
  if (envLevel === 'warn') currentLogLevel = LogLevel.WARN;
  if (envLevel === 'error') currentLogLevel = LogLevel.ERROR;
}

/**
 * Configure logging level
 * @param level - New log level to set
 */
function setLogLevel(level: LogLevel): void {
  currentLogLevel = level;
}

/**
 * Format log message with timestamp and optional metadata
 * @param message - Message to log
 * @param level - Log level icon
 * @param metadata - Additional data to log
 * @returns Formatted log string
 */
function formatLogMessage(message: string, level: string, metadata?: any): string {
  const timestamp = new Date().toISOString();
  let formattedMessage = `${timestamp} ${level} ${message}`;
  
  if (metadata) {
    if (typeof metadata === 'object') {
      try {
        formattedMessage += ` ${JSON.stringify(metadata)}`;
      } catch (e) {
        formattedMessage += ` [Object]`;
      }
    } else {
      formattedMessage += ` ${metadata}`;
    }
  }
  
  return formattedMessage;
}

/**
 * Debug level logging
 * @param message - Message to log
 * @param metadata - Additional data to log
 */
function debug(message: string, metadata?: any): void {
  if (currentLogLevel <= LogLevel.DEBUG) {
    console.debug(formatLogMessage(message, '🐛', metadata));
  }
}

/**
 * Info level logging
 * @param message - Message to log
 * @param metadata - Additional data to log
 */
function info(message: string, metadata?: any): void {
  if (currentLogLevel <= LogLevel.INFO) {
    console.info(formatLogMessage(message, 'ℹ️', metadata));
  }
}

/**
 * Warning level logging
 * @param message - Message to log
 * @param metadata - Additional data to log
 */
function warn(message: string, metadata?: any): void {
  if (currentLogLevel <= LogLevel.WARN) {
    console.warn(formatLogMessage(message, '⚠️', metadata));
  }
}

/**
 * Error level logging
 * @param message - Message to log
 * @param metadata - Additional data to log
 */
function error(message: string, metadata?: any): void {
  if (currentLogLevel <= LogLevel.ERROR) {
    console.error(formatLogMessage(message, '❌', metadata));
  }
}

/**
 * Group related logs together
 * @param label - Group label
 * @param fn - Function containing grouped logs
 */
function group(label: string, fn: () => void): void {
  if (console.group) {
    console.group(label);
    try {
      fn();
    } finally {
      console.groupEnd();
    }
  } else {
    // Fallback for environments without console.group
    info(`--- ${label} ---`);
    try {
      fn();
    } finally {
      info(`--- End ${label} ---`);
    }
  }
}

/**
 * Log performance timing
 * @param label - Timer label
 * @param fn - Function to time
 * @returns Result of the timed function
 */
async function time<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const startTime = performance ? performance.now() : Date.now();
  try {
    const result = await fn();
    const duration = (performance ? performance.now() : Date.now()) - startTime;
    if (currentLogLevel <= LogLevel.DEBUG) {
      debug(`${label} completed in ${duration.toFixed(2)}ms`);
    }
    return result;
  } catch (err) {
    const duration = (performance ? performance.now() : Date.now()) - startTime;
    error(`${label} failed after ${duration.toFixed(2)}ms`, err);
    throw err;
  }
}

/**
 * Export logger functions
 */
export const logger = {
  debug,
  info,
  warn,
  error,
  group,
  time,
  setLogLevel,
  LogLevel
};