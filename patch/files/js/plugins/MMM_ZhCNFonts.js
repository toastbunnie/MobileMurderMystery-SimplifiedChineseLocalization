/*:
 * @target MZ
 * @plugindesc Chinese companions for the original Options Core font choices.
 * @orderAfter VisuMZ_1_OptionsCore
 */
(() => {
    "use strict";

    const locale = "Chinese(Simplified)";
    const fontOption = "textFont";
    const pixel = "MMM CJK Pixel";
    const sans = "MMM CJK Sans";
    const serif = "MMM CJK Serif";
    const rounded = "MMM CJK Rounded";
    const display = "MMM CJK Display";
    const wenKai = "MMM CJK WenKai";
    const fontFiles = [
        [pixel, "zh-CN/FusionPixel12-SC.woff2"],
        [sans, "zh-CN/NotoSansSC-Regular.woff2"],
        [serif, "zh-CN/NotoSerifSC-Regular.woff2"],
        [rounded, "zh-CN/ZCOOLQingKeHuangYou-Regular.woff2"],
        [display, "zh-CN/SmileySans-Oblique.otf.woff2"],
        [wenKai, "zh-CN/LXGWWenKai-Regular.ttf"]
    ];
    const originalLabels = TextManager.optionsCoreFonts;
    const chineseFamilies = {
        Default: pixel,
        Arial: sans,
        Candara: rounded,
        Calibri: rounded,
        Garamond: wenKai,
        Georgia: serif,
        "Gill Sans MT": rounded,
        Helvetica: sans,
        Impact: display,
        Lato: sans,
        Verdana: sans,
        Rockwell: serif,
        "Segoe UI": sans,
        Tahoma: sans,
        Times: serif,
        "Trebuchet MS": rounded
    };

    // Earlier patch versions stored a number from their expanded menu.
    const legacyChineseChoices = [
        "Default", "Lato", "Times", "Candara", "Impact", "Garamond",
        ...originalLabels.slice(1)
    ];

    const isChinese = () => ConfigManager.textLocale === locale;
    const validIndex = value => Number.isInteger(value) && value >= 0 && value < originalLabels.length
        ? value
        : 0;

    ConfigManager.zhCNTextFont = 0;
    const makeData = ConfigManager.makeData;
    ConfigManager.makeData = function() {
        const data = makeData.call(this);
        data.zhCNTextFont = originalLabels[validIndex(this.zhCNTextFont)];
        return data;
    };
    const applyData = ConfigManager.applyData;
    ConfigManager.applyData = function(data) {
        applyData.call(this, data);
        const saved = data.zhCNTextFont;
        if (saved === undefined) {
            this.zhCNTextFont = validIndex(this.textFont);
        } else {
            const name = Number.isInteger(saved) ? legacyChineseChoices[saved] : saved;
            this.zhCNTextFont = validIndex(originalLabels.indexOf(name));
        }
    };

    const loadGameFonts = Scene_Boot.prototype.loadGameFonts;
    Scene_Boot.prototype.loadGameFonts = function() {
        loadGameFonts.call(this);
        for (const [family, file] of fontFiles) {
            FontManager.load(family, file);
        }
    };

    const mainFontFace = Game_System.prototype.mainFontFace;
    Game_System.prototype.mainFontFace = function() {
        if (isChinese()) {
            const index = validIndex(ConfigManager.zhCNTextFont);
            const name = originalLabels[index];
            const latin = index === 0 ? "rmmz-mainfont" : name;
            const chinese = chineseFamilies[name] || sans;
            const stack = [latin, chinese];
            if (chinese !== sans) {
                stack.push(sans);
            }
            stack.push($dataSystem.advanced.fallbackFonts);
            return stack.join(", ");
        }
        return mainFontFace.call(this);
    };

    const getConfigValue = Window_Options.prototype.getConfigValue;
    Window_Options.prototype.getConfigValue = function(symbol) {
        if (symbol === fontOption && isChinese()) {
            return ConfigManager.zhCNTextFont;
        }
        return getConfigValue.call(this, symbol);
    };
    const setConfigValue = Window_Options.prototype.setConfigValue;
    Window_Options.prototype.setConfigValue = function(symbol, value) {
        if (symbol === fontOption && isChinese()) {
            ConfigManager.zhCNTextFont = validIndex(value);
        } else {
            setConfigValue.call(this, symbol, value);
        }
    };
})();
