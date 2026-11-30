// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseIncomingUrl, buildPackFile, parsePackFile, packFileName, appIntentUrl, isAndroidBrowser,
} from '../src/utils/incomingLink.ts';
import { PUBLIC_SITE_URL } from '../src/config/site.ts';

test('kiruvchi havola: App Links /p/KOD va eski ?pack=KOD', () => {
  assert.deepEqual(parseIncomingUrl(`${PUBLIC_SITE_URL}/p/abc1234`), { kind: 'pack', code: 'ABC1234', ref: null });
  assert.deepEqual(parseIncomingUrl(`${PUBLIC_SITE_URL}/p/ABC1234/?ref=x7k9p2a`), { kind: 'pack', code: 'ABC1234', ref: 'X7K9P2A' });
  assert.deepEqual(parseIncomingUrl(`${PUBLIC_SITE_URL}/?pack=ABC1234&ref=X7K9P2A`), { kind: 'pack', code: 'ABC1234', ref: 'X7K9P2A' });
  assert.equal(parseIncomingUrl(`${PUBLIC_SITE_URL}/p/AB`), null);
  assert.equal(parseIncomingUrl(`${PUBLIC_SITE_URL}/settings?pack=ABC1234`), null);
  assert.equal(parseIncomingUrl(`${PUBLIC_SITE_URL}/`), null);
  assert.equal(parseIncomingUrl('http://example.com/p/ABC1234'), null);
});

test('kiruvchi havola: idrok://pack/KOD', () => {
  assert.deepEqual(parseIncomingUrl('idrok://pack/abc1234'), { kind: 'pack', code: 'ABC1234', ref: null });
  assert.deepEqual(parseIncomingUrl('idrok://pack/ABC1234?ref=X7K9P2A'), { kind: 'pack', code: 'ABC1234', ref: 'X7K9P2A' });
  assert.equal(parseIncomingUrl('idrok://other/ABC1234'), null);
  assert.equal(parseIncomingUrl('idrok://pack/'), null);
  assert.equal(parseIncomingUrl('idrok://pack/%E0%A4%A'), null);
});

test('kiruvchi havola: fayl, auth va bo\'sh qiymatlar', () => {
  const uri = 'content://org.telegram.messenger.provider/media/Telegram/Telegram Documents/Toplam.idrok';
  assert.deepEqual(parseIncomingUrl(uri), { kind: 'file', uri });
  assert.deepEqual(parseIncomingUrl('file:///sdcard/Download/a.idrok'), { kind: 'file', uri: 'file:///sdcard/Download/a.idrok' });
  assert.equal(parseIncomingUrl('com.idrok.app://login-callback#access_token=x'), null);
  assert.equal(parseIncomingUrl(''), null);
  assert.equal(parseIncomingUrl(null), null);
  assert.equal(parseIncomingUrl('not a url'), null);
});

test('.idrok fayl: yozish va o\'qish', () => {
  const text = buildPackFile({ code: 'ABC1234', title: 'Ertalabki tartib', ref: 'X7K9P2A', url: `${PUBLIC_SITE_URL}/p/ABC1234` });
  assert.deepEqual(parsePackFile(text), { code: 'ABC1234', ref: 'X7K9P2A', title: 'Ertalabki tartib' });
  const noRef = buildPackFile({ code: 'ABC1234', title: 'T', url: 'u' });
  assert.equal(JSON.parse(noRef).ref, undefined);
  assert.deepEqual(parsePackFile('﻿' + noRef), { code: 'ABC1234', ref: null, title: 'T' });
});

test('.idrok fayl: boshqa yoki buzilgan fayl rad etiladi', () => {
  assert.equal(parsePackFile('{"format":"other","code":"ABC1234"}'), null);
  assert.equal(parsePackFile('{"format":"idrok-pack","code":"ab"}'), null);
  assert.equal(parsePackFile('{"format":"idrok-pack"'), null);
  assert.equal(parsePackFile('[1,2]'), null);
  assert.equal(parsePackFile(''), null);
  assert.equal(parsePackFile(null), null);
  assert.equal(parsePackFile('{"format":"idrok-pack","code":"ABC1234","x":"' + 'a'.repeat(20000) + '"}'), null);
  assert.deepEqual(parsePackFile('{"format":"idrok-pack","code":"abc1234","ref":"bad!","title":"  "}'), { code: 'ABC1234', ref: null, title: null });
});

test('.idrok fayl nomi', () => {
  assert.equal(packFileName("Ertalabki tartib!"), 'Ertalabki-tartib.idrok');
  assert.equal(packFileName("O'qish va sport"), 'Oqish-va-sport.idrok');
  assert.equal(packFileName('Утренний режим'), 'IDROK-toplam.idrok');
  assert.equal(packFileName(''), 'IDROK-toplam.idrok');
  assert.equal(packFileName(null), 'IDROK-toplam.idrok');
  assert.ok(packFileName('a'.repeat(100)).length <= 40 + '.idrok'.length);
});

test('Android "ilovada ochish" havolasi', () => {
  assert.equal(appIntentUrl('ABC1234'), 'intent://pack/ABC1234#Intent;scheme=idrok;package=com.idrok.app;end');
  assert.equal(appIntentUrl('ABC1234', 'X7K9P2A'), 'intent://pack/ABC1234?ref=X7K9P2A#Intent;scheme=idrok;package=com.idrok.app;end');
  assert.equal(isAndroidBrowser('Mozilla/5.0 (Linux; Android 14; SM-A546E)'), true);
  assert.equal(isAndroidBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), false);
  assert.equal(isAndroidBrowser(undefined), false);
});
