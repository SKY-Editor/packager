import {derived} from 'svelte/store';
import writablePersistentStore from '../p4/persistent-store';
import englishMessages from '!../build/unstructure-translations-loader!./en.json';
import localeNames from './locale-names.json';

const allMessages = {
  en: () => englishMessages,
  // Generated code:
  /*===*/
  "ab": () => require("./ab.json"),
  "af": () => require("./af.json"),
  "am": () => require("./am.json"),
  "an": () => require("./an.json"),
  "ar": () => require("./ar.json"),
  "ast": () => require("./ast.json"),
  "az": () => require("./az.json"),
  "be": () => require("./be.json"),
  "bg": () => require("./bg.json"),
  "bn": () => require("./bn.json"),
  "ca": () => require("./ca.json"),
  "ckb": () => require("./ckb.json"),
  "cs": () => require("./cs.json"),
  "cy": () => require("./cy.json"),
  "da": () => require("./da.json"),
  "de": () => require("./de.json"),
  "el": () => require("./el.json"),
  "eo": () => require("./eo.json"),
  "es": () => require("./es.json"),
  "es-419": () => require("./es-419.json"),
  "et": () => require("./et.json"),
  "eu": () => require("./eu.json"),
  "fa": () => require("./fa.json"),
  "fi": () => require("./fi.json"),
  "fil": () => require("./fil.json"),
  "fr": () => require("./fr.json"),
  "fy": () => require("./fy.json"),
  "ga": () => require("./ga.json"),
  "gd": () => require("./gd.json"),
  "gl": () => require("./gl.json"),
  "ha": () => require("./ha.json"),
  "he": () => require("./he.json"),
  "hi": () => require("./hi.json"),
  "hr": () => require("./hr.json"),
  "ht": () => require("./ht.json"),
  "hu": () => require("./hu.json"),
  "hy": () => require("./hy.json"),
  "id": () => require("./id.json"),
  "is": () => require("./is.json"),
  "it": () => require("./it.json"),
  "ja": () => require("./ja.json"),
  "ja-Hira": () => require("./ja-Hira.json"),
  "ka": () => require("./ka.json"),
  "kk": () => require("./kk.json"),
  "km": () => require("./km.json"),
  "ko": () => require("./ko.json"),
  "ku": () => require("./ku.json"),
  "lt": () => require("./lt.json"),
  "lv": () => require("./lv.json"),
  "mi": () => require("./mi.json"),
  "mn": () => require("./mn.json"),
  "nb": () => require("./nb.json"),
  "nl": () => require("./nl.json"),
  "nn": () => require("./nn.json"),
  "nso": () => require("./nso.json"),
  "oc": () => require("./oc.json"),
  "or": () => require("./or.json"),
  "pl": () => require("./pl.json"),
  "pt": () => require("./pt.json"),
  "pt-br": () => require("./pt-br.json"),
  "qu": () => require("./qu.json"),
  "rap": () => require("./rap.json"),
  "ro": () => require("./ro.json"),
  "ru": () => require("./ru.json"),
  "sk": () => require("./sk.json"),
  "sl": () => require("./sl.json"),
  "sr": () => require("./sr.json"),
  "sv": () => require("./sv.json"),
  "sw": () => require("./sw.json"),
  "th": () => require("./th.json"),
  "tn": () => require("./tn.json"),
  "tr": () => require("./tr.json"),
  "uk": () => require("./uk.json"),
  "uz": () => require("./uz.json"),
  "vi": () => require("./vi.json"),
  "xh": () => require("./xh.json"),
  "zh-cn": () => require("./zh-cn.json"),
  "zh-tw": () => require("./zh-tw.json"),
  "zu": () => require("./zu.json"),
  /*===*/
};

const KNOWN_GOOD_LANGUAGES = ['en', 'es', 'ja', 'nl', 'it', 'sl'];
const getInitialLocale = () => [
  navigator.language.toLowerCase(),
  navigator.language.toLowerCase().split('-')[0]
].find(i => KNOWN_GOOD_LANGUAGES.includes(i) && allMessages[i]) || 'en';

const locale = writablePersistentStore('P4.locale', getInitialLocale());
locale.subscribe((lang) => {
  if (!allMessages[lang]) {
    locale.set('en');
  }
  document.documentElement.lang = lang;
});

const getProperty = (obj, id) => {
  const parts = id.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    obj = obj[parts[i]];
    if (!obj) {
      return null;
    }
  }
  return obj[parts[parts.length - 1]] || null;
};

const translate = derived(locale, (locale) => {
  const localMessages = allMessages[locale]();
  /**
   * @param {string} id Message ID
   * @returns {string} Translated message
   */
  const translateMessage = (id) => {
    return getProperty(localMessages, id) || getProperty(englishMessages, id) || id;
  };
  translate.translate = translateMessage;
  return translateMessage;
});

export {
  locale,
  localeNames,
  translate as _
};
