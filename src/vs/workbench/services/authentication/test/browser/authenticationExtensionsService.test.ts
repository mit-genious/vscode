/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { Event } from '../../../../../base/common/event.js';
import { mock } from '../../../../../base/test/common/mock.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../base/test/common/utils.js';
import { IDialogService } from '../../../../../platform/dialogs/common/dialogs.js';
import { NullLogService } from '../../../../../platform/log/common/log.js';
import { IQuickInputService } from '../../../../../platform/quickinput/common/quickInput.js';
import { StorageScope, StorageTarget } from '../../../../../platform/storage/common/storage.js';
import { URI } from '../../../../../base/common/uri.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { testWorkspace } from '../../../../../platform/workspace/test/common/testWorkspace.js';
import { IActivityService } from '../../../activity/common/activity.js';
import { TestProductService, TestStorageService } from '../../../../test/common/workbenchTestServices.js';
import { IAuthenticationAccessService } from '../../browser/authenticationAccessService.js';
import { AuthenticationExtensionsService } from '../../browser/authenticationExtensionsService.js';
import { IAuthenticationUsageService } from '../../browser/authenticationUsageService.js';
import { IAuthenticationService } from '../../common/authentication.js';

suite('AuthenticationExtensionsService', () => {
	const disposables = ensureNoDisposablesAreLeakedInTestSuite();
	const KEY = 'ext.id-github';

	/**
	 * Simulates windows that share application storage. Opening a folder swaps in that
	 * workspace's own storage, as VS Code does when a different workspace is opened.
	 */
	function createWindow() {
		const storageService = disposables.add(new TestStorageService());
		const workspaceStorage = new Map<string, string | undefined>();
		let folders: URI[] = [];
		const workspaceContextService = new class extends mock<IWorkspaceContextService>() {
			override getWorkspace() {
				return testWorkspace(...folders);
			}
		}();
		const authenticationService = new class extends mock<IAuthenticationService>() {
			override readonly onDidChangeSessions = Event.None;
			override readonly onDidUnregisterAuthenticationProvider = Event.None;
		}();
		const accessService = new class extends mock<IAuthenticationAccessService>() {
			override isAccessAllowed() { return false; }
		}();
		const service = disposables.add(new AuthenticationExtensionsService(
			new class extends mock<IActivityService>() { }(),
			storageService,
			new class extends mock<IDialogService>() { }(),
			new class extends mock<IQuickInputService>() { }(),
			TestProductService,
			authenticationService,
			new class extends mock<IAuthenticationUsageService>() { }(),
			accessService,
			new NullLogService(),
			workspaceContextService,
		));
		const open = (path: string) => {
			if (folders.length) {
				workspaceStorage.set(folders[0].toString(), storageService.get(KEY, StorageScope.WORKSPACE));
			}
			folders = [URI.file(path)];
			const saved = workspaceStorage.get(folders[0].toString());
			if (saved === undefined) {
				storageService.remove(KEY, StorageScope.WORKSPACE);
			} else {
				storageService.store(KEY, saved, StorageScope.WORKSPACE, StorageTarget.MACHINE);
			}
		};
		const pick = (label: string) => service.updateAccountPreference('ext.id', 'github', { id: label, label });
		const current = () => service.getAccountPreference('ext.id', 'github');
		return { open, pick, current };
	}

	test('unrelated workspaces keep separate accounts', () => {
		const w = createWindow();
		w.open('/work');
		w.pick('work-account');
		w.open('/personal');
		assert.strictEqual(w.current(), undefined, 'a new workspace does not reuse another workspace\'s account');
		w.pick('personal-account');
		w.open('/work');
		assert.strictEqual(w.current(), 'work-account');
		w.open('/personal');
		assert.strictEqual(w.current(), 'personal-account');
	});

	test('a sub workspace uses the master workspace account', () => {
		const w = createWindow();
		w.open('/work');
		w.pick('work-account');
		w.open('/work/project-a');
		assert.strictEqual(w.current(), 'work-account');

		// Changing the master workspace account also changes the sub workspace.
		w.open('/work');
		w.pick('other-work-account');
		w.open('/work/project-a');
		assert.strictEqual(w.current(), 'other-work-account');
	});

	test('a sub workspace can choose its own account', () => {
		const w = createWindow();
		w.open('/work');
		w.pick('work-account');
		w.open('/work/project-a');
		w.pick('special-account');
		w.open('/work');
		w.pick('other-work-account');
		w.open('/work/project-a');
		assert.strictEqual(w.current(), 'special-account');
	});

	test('the closest master workspace wins', () => {
		const w = createWindow();
		w.open('/work');
		w.pick('work-account');
		w.open('/work/team');
		w.pick('team-account');
		w.open('/work/team/project-a');
		assert.strictEqual(w.current(), 'team-account');
		w.open('/workshop');
		assert.strictEqual(w.current(), undefined, 'a sibling folder with a similar name is not a sub workspace');
	});
});
