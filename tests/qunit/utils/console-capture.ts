/**
 * Browser console log capture utilities for QUnit tests
 */

import type { Page, Request } from '@playwright/test';
import { appendFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export interface ConsoleLogEntry {
    level: 'log' | 'error' | 'warn' | 'info' | 'debug';
    message: string;
    timestamp: number;
    args: unknown[];
    stack?: string;
}

export interface ConsoleCapture {
    logs: ConsoleLogEntry[];
    errors: ConsoleLogEntry[];
    warnings: ConsoleLogEntry[];
}

const ERROR_EVENT_LEVELS = new Set([
    'error',
    'pageerror',
    'unhandled error',
    'unhandled rejection',
    'requestfailed',
    'crash'
]);

const pageEvents = new WeakMap<Page, string[]>();

export function clearConsoleCapture(page: Page): void {
    pageEvents.set(page, []);
}

function normalizeLevel(level: string): ConsoleLogEntry['level'] {
    const normalized = level.toLowerCase();

    if (normalized === 'warn' || normalized === 'warning') {
        return 'warn';
    }

    if (normalized === 'info') {
        return 'info';
    }

    if (normalized === 'debug') {
        return 'debug';
    }

    if (ERROR_EVENT_LEVELS.has(normalized)) {
        return 'error';
    }

    return 'log';
}

/**
 * Sets up comprehensive console log capture with filtering and formatting
 */
export async function setupConsoleCapture(page: Page): Promise<void> {
    const requestEvents = new WeakMap<Request, string[]>();
    clearConsoleCapture(page);
    const pushBrowserLogEntry = (
        level: string,
        message: string,
        timestamp: number,
        events = pageEvents.get(page)
    ): void => {
        events?.push(
            `[${new Date(timestamp).toISOString()}] ` +
            `[${level.toUpperCase()}] ${message}`
        );
    };

    // Listen to console events from Playwright
    page.on('console', (msg) => {
        const level = msg.type();
        const text = msg.text();
        const timestamp = Date.now();
        
        // Skip QUnit's own console output to reduce noise
        if (text.includes('QUnit') && (text.includes('Running') || text.includes('Finished'))) {
            return;
        }
        
        pushBrowserLogEntry(level, text, timestamp);
    });

    // Capture non-console browser events that also show up in Playwright UI
    page.on('pageerror', error => {
        const stack = error.stack ? `\n${error.stack}` : '';
        const message = `${error.message}${stack}`;
        pushBrowserLogEntry('pageerror', message, Date.now());
    });

    page.on('request', request => {
        const events = pageEvents.get(page);
        if (events) {
            requestEvents.set(request, events);
        }
    });
    page.on('requestfinished', request => requestEvents.delete(request));
    page.on('requestfailed', request => {
        const errorText = request.failure()?.errorText || 'Unknown failure';
        const message = `${request.method()} ${request.url()} - ${errorText}`;
        const events = requestEvents.get(request);
        if (events) {
            pushBrowserLogEntry('requestfailed', message, Date.now(), events);
            requestEvents.delete(request);
        }
    });

    page.on('crash', () => {
        pushBrowserLogEntry('crash', 'Page crashed during test execution', Date.now());
    });
    
    // Setup browser-side console interception for more detailed capture
    await page.evaluate(() => {
        // Store original console methods
        const originalConsole = {
            log: console.log,
            error: console.error,
            warn: console.warn,
            info: console.info,
            debug: console.debug
        };
        
        // Initialize capture arrays
        window.__qunitBrowserLogs__ ??= [];
        window.__qunitConsoleErrors__ ??= [];
        
        function formatArgs(args: unknown[]): string {
            return args.map(arg => {
                if (arg === null) return 'null';
                if (arg === undefined) return 'undefined';
                if (typeof arg === 'string' || typeof arg === 'number' || typeof arg === 'boolean') {
                    return String(arg);
                }
                if (typeof arg === 'object') {
                    try {
                        return JSON.stringify(arg, null, 2);
                    } catch {
                        return '[object Object]';
                    }
                }
                return '[Unknown Type]';
            }).join(' ');
        }
        
        function captureConsole(
            level: string, 
            originalMethod: (...args: unknown[]) => void
        ) {
            return function (...args: unknown[]) {
                const timestamp = new Date().toISOString();
                const message = formatArgs(args);
                const entry = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
                
                // Filter out noisy or irrelevant messages
                const shouldCapture = !message.includes('QUnit') || 
                    message.includes('error') || 
                    message.includes('failed');
                
                if (shouldCapture) {
                    window.__qunitBrowserLogs__?.push(entry);
                    
                    if (level === 'error') {
                        window.__qunitConsoleErrors__?.push(entry);
                    }
                }
                
                // Call original method
                originalMethod.apply(console, args);
            };
        }
        
        // Override console methods
        console.log = captureConsole('log', originalConsole.log);
        console.error = captureConsole('error', originalConsole.error);
        console.warn = captureConsole('warn', originalConsole.warn);
        console.info = captureConsole('info', originalConsole.info);
        console.debug = captureConsole('debug', originalConsole.debug);
        
        // Capture unhandled errors with more detail
        window.addEventListener('error', (event) => {
            const timestamp = new Date().toISOString();
            const errorMsg = `[${timestamp}] [UNHANDLED ERROR] ${event.message}`;
            const location = `at ${event.filename}:${event.lineno}:${event.colno}`;
            const fullError = `${errorMsg} ${location}`;
            
            window.__qunitConsoleErrors__?.push(fullError);
            window.__qunitBrowserLogs__?.push(fullError);
            
            // Try to capture stack trace if available
            if (event.error && typeof event.error === 'object' && 'stack' in event.error) {
                const errorObj = event.error as Record<string, unknown>;
                let errorStack = 'No stack trace';
                if (errorObj.stack && typeof errorObj.stack === 'string') {
                    errorStack = errorObj.stack;
                }
                const stackTrace = `[${timestamp}] [STACK TRACE] ${errorStack}`;
                window.__qunitBrowserLogs__?.push(stackTrace);
            }
        });
        
        // Capture unhandled promise rejections
        window.addEventListener('unhandledrejection', (event) => {
            const timestamp = new Date().toISOString();
            let reason = 'Unknown reason';
            
            if (event.reason instanceof Error) {
                const stack = event.reason.stack ? '\n' + event.reason.stack : '';
                reason = `${event.reason.message}${stack}`;
            } else {
                reason = String(event.reason);
            }
            
            const errorMsg = `[${timestamp}] [UNHANDLED REJECTION] ${reason}`;
            window.__qunitConsoleErrors__?.push(errorMsg);
            window.__qunitBrowserLogs__?.push(errorMsg);
        });
    });
}

/**
 * Retrieves and formats captured console logs
 */
export async function getCapturedConsoleLogs(
    page: Page
): Promise<ConsoleCapture> {
    const browserLogs = await page.evaluate(() =>
        window.__qunitBrowserLogs__ || []);
    const events = [...browserLogs, ...(pageEvents.get(page) ?? [])];
    // Both sources prefix each entry with a UTC ISO timestamp.
    events.sort((a, b) => a.slice(0, 25).localeCompare(b.slice(0, 25)));
    
    // Parse and categorize logs
    const logs: ConsoleLogEntry[] = [];
    const errors: ConsoleLogEntry[] = [];
    const warnings: ConsoleLogEntry[] = [];
    
    events.forEach(logEntry => {
        const match = logEntry.match(/^\[(.*?)\] \[(.*?)\] ([\s\S]*)$/);
        if (match) {
            const [, timestamp, rawLevel] = match;
            const level = normalizeLevel(rawLevel);

            const entry: ConsoleLogEntry = {
                level,
                message: logEntry,
                timestamp: new Date(timestamp).getTime(),
                args: [logEntry]
            };
            
            logs.push(entry);
            
            if (level === 'error') {
                errors.push(entry);
            } else if (level === 'warn') {
                warnings.push(entry);
            }
            return;
        }

        logs.push({
            level: 'log',
            message: String(logEntry),
            timestamp: Date.now(),
            args: [logEntry]
        });
    });
    
    return { logs, errors, warnings };
}

/**
 * Formats console logs for display in error reports
 */
export function formatConsoleLogs(capture: ConsoleCapture): string {
    if (capture.logs.length === 0) {
        return 'No console output captured';
    }
    
    const sections = [];
    
    if (capture.warnings.length > 0) {
        sections.push(`⚠️  Console Warnings (${capture.warnings.length}):`);
        sections.push(capture.warnings.map(entry => `   ${entry.message}`).join('\n'));
    }
    
    const otherLogs = capture.logs.filter(log => 
        log.level !== 'error' && log.level !== 'warn'
    );
    
    if (otherLogs.length > 0) {
        sections.push(`📝 Other Console Output (${otherLogs.length}):`);
        const formattedLogs = otherLogs.map(entry => {
            const level = entry.level.toUpperCase();
            return `   [${level}] ${entry.message}`;
        }).join('\n');
        sections.push(formattedLogs);
    }
    
    return sections.join('\n\n');
}

export function createQUnitFailureHandler(
    page: Page,
    testPath: string,
    logFilePath: string
): (error: unknown) => Promise<never> {
    return async error => {
        try {
            const { logs } = await getCapturedConsoleLogs(page);
            if (logs.length) {
                await appendFile(logFilePath, [
                    `[${new Date().toISOString()}] ${testPath}`,
                    ...logs.map(log => `  ${log.message}`),
                    '-'.repeat(80),
                    ''
                ].join('\n'));
            }
            await writeFile(
                join(dirname(logFilePath), '.console-log-note-printed.log'),
                `${new Date().toISOString()}\n`
            );
        } catch (logError) {
            console.warn('Could not save QUnit browser logs', logError);
        }
        throw error;
    };
}
