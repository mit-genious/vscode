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
import { StorageScope } from '../../../../../platform/storage/common/storage.js';
import { IActivityService } from '../../../activity/common/activity.js';
import { TestProductService, TestStorageService } from '../../../../test/common/workbenchTestServices.js';
import { IAuthenticationAccessService } from '../../browser/authenticationAccessService.js';
import { AuthenticationExtensionsService } from '../../browser/authenticationExtensionsService.js';
import { IAuthenticationUsageService } from '../../browser/authenticationUsageService.js';
import { IAuthenticationService } from '../../common/authentication.js';

suite('AuthenticationExtensionsService', () => {
	const disposables = ensureNoDisposablesAreLeakedInTestSuite();

	function createService(storageService: TestStorageService): AuthenticationExtensionsService {
		const authenticationService = new class extends mock<IAuthenticationService>() {
			override readonly onDidChangeSessions = Event.None;
			override readonly onDidUnregisterAuthenticationProvider = Event.None;
		}();
		const accessService = new class extends mock<IAuthenticationAccessService>() {
			override isAccessAllowed() { return false; }
		}();
		return disposables.add(new AuthenticationExtensionsService(
			new class extends mock<IActivityService>() { }(),
			storageService,
			new class extends mock<IDialogService>() { }(),
			new class extends mock<IQuickInputService>() { }(),
			TestProductService,
			authenticationService,
			new class extends mock<IAuthenticationUsageService>() { }(),
			accessService,
			new NullLogService(),
		));
	}

	test('changing the account in one workspace keeps the default for other workspaces', () => {
		const storageService = disposables.add(new TestStorageService());
		const service = createService(storageService);

		service.updateAccountPreference('ext.id', 'github', { id: '1', label: 'personal' });
		assert.strictEqual(service.getAccountPreference('ext.id', 'github'), 'personal');

		service.updateAccountPreference('ext.id', 'github', { id: '2', label: 'work' });
		assert.strictEqual(service.getAccountPreference('ext.id', 'github'), 'work');

		// Simulate opening another workspace that has no preference of its own.
		storageService.remove('ext.id-github', StorageScope.WORKSPACE);
		assert.strictEqual(service.getAccountPreference('ext.id', 'github'), 'personal');
	});

	test('the first account chosen seeds the default for new workspaces', () => {
		const storageService = disposables.add(new TestStorageService());
		const service = createService(storageService);

		service.updateAccountPreference('ext.id', 'github', { id: '2', label: 'work' });
		assert.strictEqual(storageService.get('ext.id-github', StorageScope.APPLICATION), 'work');
	});
});
