import * as vscode from 'vscode';
import * as path from 'path';

export interface Settings {
    token?: string;
    base_url?: string;
    timeout?: number;
    debug?: boolean;
}

/**
 * Load settings: first from VS Code configuration (UI / User & Workspace),
 * then fallback to .vscode/settings.json in workspace for backwards compatibility.
 */
export async function loadSettings(): Promise<Settings> {
    const config = vscode.workspace.getConfiguration('one-ai');
    const fromConfig = {
        token: config.get<string>('token')?.trim() || undefined,
        base_url: config.get<string>('base_url')?.trim() || undefined,
        timeout: config.get<number>('timeout'),
        debug: config.get<boolean>('debug')
    };
    if (fromConfig.token) {
        return fromConfig;
    }
    try {
        const folders = vscode.workspace.workspaceFolders;
        if (!folders || folders.length === 0) {
            return fromConfig;
        }
        const workspaceRoot = folders[0].uri.fsPath;
        const settingsPath = path.join(workspaceRoot, '.vscode', 'settings.json');
        const raw = (await vscode.workspace.fs.readFile(vscode.Uri.file(settingsPath))).toString();
        const obj = JSON.parse(raw);
        return {
            token: obj['one-ai.token'] || obj.token || fromConfig.token,
            base_url: obj['one-ai.base_url'] || obj.base_url || obj.baseUrl || obj['base_url'] || fromConfig.base_url,
            timeout: obj['one-ai.timeout'] ?? obj.timeout ?? fromConfig.timeout,
            debug: obj['one-ai.debug'] ?? obj.debug ?? fromConfig.debug
        };
    } catch {
        return fromConfig;
    }
}

export function getAutoConnectSetting(): boolean {
    const config = vscode.workspace.getConfiguration('one-ai');
    return config.get<boolean>('autoConnect', true);
}