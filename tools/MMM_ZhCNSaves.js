/*:
 * @target MZ
 * @plugindesc Shares game progress with the Steam installation and keeps patch settings local.
 */
(() => {
    "use strict";

    const settings = process.env.MMM_ZHCN_SETTINGS_DIR;
    if (!settings) return;

    const fs = require("fs");
    const path = require("path");
    const crypto = require("crypto");
    const originalFilePath = StorageManager.filePath;
    const shared = process.env.MMM_ZHCN_SHARED_SAVE_DIR;
    if (shared) {
        StorageManager.fileDirectoryPath = function() {
            return path.join(shared, path.sep);
        };
    }

    StorageManager.filePath = function(name) {
        if (name === "config") return path.join(settings, "config.rmmzsave");
        return originalFilePath.call(this, name);
    };

    async function importPreviousSaves() {
        const previousIndex = path.join(settings, "global.rmmzsave");
        if (!fs.existsSync(previousIndex)) return;

        const shared = fs.realpathSync(StorageManager.fileDirectoryPath());
        const key = crypto.createHash("sha256").update(shared.toLowerCase()).digest("hex").slice(0, 20);
        const record = path.join(settings, "imported-" + key + ".json");
        const imported = new Set(fs.existsSync(record) ? JSON.parse(fs.readFileSync(record, "utf8")) : []);
        const previous = await StorageManager.zipToJson(fs.readFileSync(previousIndex, "utf8")).then(JSON.parse);
        const current = StorageManager.exists("global") ? await StorageManager.loadObject("global") : [];
        if (!Array.isArray(previous) || !Array.isArray(current)) throw new Error("Invalid save index");

        const lastSlot = DataManager.maxSavefiles();
        const slots = Array.from({ length: lastSlot + 1 }, (_, index) => index);
        const created = [];
        let indexChanged = false;
        try {
            for (const [number, info] of previous.entries()) {
                if (!info || imported.has(number)) continue;
                const source = path.join(settings, DataManager.makeSavename(number) + ".rmmzsave");
                if (!fs.existsSync(source)) continue;
                const data = fs.readFileSync(source);
                const target = id => StorageManager.filePath(DataManager.makeSavename(id));
                const existing = slots.find(id => fs.existsSync(target(id)) && data.equals(fs.readFileSync(target(id))));
                if (existing !== undefined) {
                    if (!current[existing]) {
                        current[existing] = info;
                        indexChanged = true;
                    }
                    imported.add(number);
                    continue;
                }
                const available = id => !current[id] && !fs.existsSync(target(id));
                const destination = number <= lastSlot && available(number)
                    ? number
                    : slots.find(id => id > 0 && available(id));
                if (destination === undefined) continue;

                // Publish the complete file in an empty slot, even if the game exits mid-import.
                const filename = target(destination);
                const temporary = filename + "." + crypto.randomBytes(8).toString("hex") + ".tmp";
                try {
                    fs.writeFileSync(temporary, data, { flag: "wx" });
                    fs.linkSync(temporary, filename);
                    created.push(filename);
                } finally {
                    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
                }
                current[destination] = info;
                indexChanged = true;
                imported.add(number);
            }
            if (indexChanged) await StorageManager.saveObject("global", current);
        } catch (error) {
            for (const filename of created) fs.unlinkSync(filename);
            throw error;
        }

        const temporary = record + ".tmp";
        fs.writeFileSync(temporary, JSON.stringify([...imported]));
        fs.renameSync(temporary, record);
    }

    const loadPlayerData = Scene_Boot.prototype.loadPlayerData;
    Scene_Boot.prototype.loadPlayerData = function() {
        importPreviousSaves()
            .catch(error => console.warn("Could not import previous Chinese patch saves", error))
            .finally(() => loadPlayerData.call(this));
    };
})();
