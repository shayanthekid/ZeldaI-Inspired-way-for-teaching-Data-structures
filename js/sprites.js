/* ==========================================================================
   CodeQuest: C# Data Structures Edition
   Procedural 16x16 Pixel-Art Sprite Matrices (100% Offline, Zero External Assets)
   ========================================================================== */

window.CodeQuest = window.CodeQuest || {};

(function (CQ) {
    'use strict';

    var PALETTE = {
        '.': null,
        'K': '#0f141e', // Outline dark
        'W': '#f8fafc', // Pure white highlight
        'G': '#22c55e', // Hero tunic green
        'g': '#15803d', // Hero tunic dark green
        'L': '#86efac', // Light green highlight
        'S': '#fcd3a1', // Skin tone
        's': '#d99b66', // Skin shadow
        'Y': '#fbbf24', // Gold / yellow
        'y': '#b45309', // Dark gold / bronze
        'O': '#f97316', // Bright orange flame
        'R': '#ef4444', // Ruby red
        'r': '#991b1b', // Dark crimson
        'B': '#38bdf8', // Bright cyan / steel glint
        'b': '#1d4ed8', // Royal blue
        'N': '#1e3a8a', // Deep navy
        'C': '#94a3b8', // Steel silver
        'c': '#475569', // Dark iron
        'D': '#334155', // Slate charcoal
        'M': '#78350f', // Wood / leather brown
        'm': '#451a03', // Dark wood
        'P': '#a855f7', // Purple bat / arcane
        'p': '#6b21a8', // Dark purple
        'E': '#e2e8f0', // Bone / off-white
        'e': '#cbd5e1', // Bone shadow
        'T': '#2dd4bf'  // Teal energy
    };

    var MATRICES = {
        hero_idle1: [
            '.....KKKKKK.....',
            '....KGGGGGGK....',
            '...KGLGGGGggK...',
            '...KYYYYYYYYK...',
            '...KSSSSSSSSK...',
            '...KSKSSSKSSK...',
            '...KSSSSSSSSK...',
            '....KssssssK....',
            '...KGGGGGGGGK...',
            '..KGLGGYYGGggK..',
            '..KSKGGMMGGKSK..',
            '..KKKGGGGGGKKK..',
            '....KggggggK....',
            '....KMMKKMMK....',
            '....KmmKKmmK....',
            '....KKKKKKKK....'
        ],
        hero_idle2: [
            '................',
            '.....KKKKKK.....',
            '....KGGGGGGK....',
            '...KGLGGGGggK...',
            '...KYYYYYYYYK...',
            '...KSSSSSSSSK...',
            '...KSKSSSKSSK...',
            '...KSSSSSSSSK...',
            '....KssssssK....',
            '...KGGGGGGGGK...',
            '..KGLGGYYGGggK..',
            '..KSKGGMMGGKSK..',
            '..KKKGGGGGGKKK..',
            '....KMMKKMMK....',
            '....KmmKKmmK....',
            '....KKKKKKKK....'
        ],
        hero_celebrate: [
            '..KK.KKKKKK.KK..',
            '.KSSKGGGGGGKSSK.',
            '.KggKGLGGggKggK.',
            '..KKKYYYYYYKKK..',
            '...KSSSSSSSSK...',
            '...KSKSSSKSSK...',
            '...KSSsWWsSSK...',
            '....KssssssK....',
            '...KGGGGGGGGK...',
            '...KGLGYYGggK...',
            '...KGGGMMGGGK...',
            '....KGGGGGGK....',
            '....KggggggK....',
            '....KMMKKMMK....',
            '....KmmKKmmK....',
            '....KKKKKKKK....'
        ],
        sword: [
            '............KKK.',
            '...........KWWK.',
            '..........KWWBK.',
            '.........KWWBCK.',
            '........KWWBCK..',
            '.......KWWBCK...',
            '......KWWBCK....',
            '.....KWWBCK.....',
            '..KKKWWBCK......',
            '..KYYWCCK.......',
            '...KYYYK........',
            '...KMMYYK.......',
            '..KMMK.KK.......',
            '.KRMK...........',
            '.KKK............',
            '................'
        ],
        shield: [
            '....KKKKKKKK....',
            '..KKYYYYYYYYKK..',
            '.KYYbbbbbbbbYYK.',
            '.KYbBBBBBBBBbYK.',
            '.KYbBBWWWWBBbYK.',
            '.KYbBBWYYWBBbYK.',
            '.KYbBBWYYWBBbYK.',
            '.KYbBBWWWWBBbYK.',
            '..KYbBBBBBBbYK..',
            '..KYbbbbbbbbYK..',
            '...KYbNNNNbYK...',
            '....KYbNNbYK....',
            '.....KYbbYK.....',
            '......KYYK......',
            '.......KK.......',
            '................'
        ],
        potion: [
            '......KKKK......',
            '.....KMMMMK.....',
            '.....KmmmmK.....',
            '......KCCK......',
            '.....KCCCCK.....',
            '....KCWWWWCK....',
            '...KCRRRRRRCK...',
            '..KCRWRRRRRRCK..',
            '..KCRWRRRRRrCK..',
            '..KCRRRRRRRrCK..',
            '..KCRRRRRRrrCK..',
            '..KCrrrrrrrrCK..',
            '...KCrrrrrrCK...',
            '....KCCCCCCK....',
            '.....KKKKKK.....',
            '................'
        ],
        bomb: [
            '..........KO....',
            '.........KYOK...',
            '........KKYK....',
            '.......KYYK.....',
            '......KccK......',
            '....KKDDDDKK....',
            '...KDDCCCCDDK...',
            '..KDDCCWWCCDDK..',
            '..KDDCWDDCCDDK..',
            '..KDDDDDDDDDDK..',
            '..KDDDDDDNNNNK..',
            '..KDDDDNNNNNNK..',
            '...KDDNNNNNNK...',
            '....KKNNNNKK....',
            '......KKKK......',
            '................'
        ],
        hookshot: [
            '..........KKKK..',
            '.........KWWCK..',
            '....KKK.KWWCK...',
            '...KWWCKWWCK....',
            '..KWWCKWWCK..KK.',
            '..KCCKWWCK..KCK.',
            '...KKKCCK..KWWCK',
            '.....KCCKKWWCCK.',
            '....KYYCCCWCKK..',
            '...KYYYYCCKK....',
            '..KYYMMYYK......',
            '.KMMMMYYK.......',
            '.KmmMMKK........',
            '.KmmKK..........',
            '..KK............',
            '................'
        ],
        chest_closed: [
            '................',
            '................',
            '..KKKKKKKKKKKK..',
            '.KYYYYYYYYYYYYK.',
            '.KYMMMYMMYMMMYK.',
            '.KYMMMYMMYMMMYK.',
            '.KYYYYYYYYYYYYK.',
            '.KmmYYKWWKYYmmK.',
            '.KmmMMKCCKMMmmK.',
            '.KmmMMKKKKMMmmK.',
            '.KYmMMMMMMMMmYK.',
            '.KYmmmmmmmmmmYK.',
            '.KYYYYYYYYYYYYK.',
            '..KKKKKKKKKKKK..',
            '................',
            '................'
        ],
        chest_open: [
            '....Y..W..Y.....',
            '..KKKKKKKKKKKK..',
            '.KYYYYYYYYYYYYK.',
            '.KYmmmmmmmmmmYK.',
            '.KYYYYYYYYYYYYK.',
            '.KWWYYYYYYYYWWK.',
            '.KYYYYWWWWYYYYK.',
            '.KYYYYYYYYYYYYK.',
            '.KmmYYKWWKYYmmK.',
            '.KmmMMKCCKMMmmK.',
            '.KYmMMMMMMMMmYK.',
            '.KYmmmmmmmmmmYK.',
            '.KYYYYYYYYYYYYK.',
            '..KKKKKKKKKKKK..',
            '................',
            '................'
        ],
        skeleton: [
            '.....KKKKKK.....',
            '....KEEEEEEK....',
            '...KEEEEEEEeK...',
            '...KEKKEEKKEK...',
            '...KEKKEEKKEK...',
            '....KEEEEEeK....',
            '....KEKEKEEK....',
            '.....KKKKKK.....',
            '...KKEEEEEKK....',
            '..KEKKEKKKEKK...',
            '..KEKKEEEKEKKW..',
            '...KKKEKKKEKCK..',
            '.....KKEKKKCK...',
            '....KEK..KEK....',
            '....KeK..KeK....',
            '....KKK..KKK....'
        ],
        bat_1: [
            '................',
            '....K......K....',
            '...KPK....KPK...',
            '.KKPPPKKKPPPKK..',
            'KPPPPPPPPPPPPPK.',
            'KPPpPPPKPPPpPPK.',
            'KPPpPPYKYPPpPPK.',
            '.KPPpPPPPPPpPK..',
            '..KKpPPRRPPpKK..',
            '....KKPPPPKK....',
            '......KKKK......',
            '................',
            '................',
            '................',
            '................',
            '................'
        ],
        bat_2: [
            '................',
            '................',
            '.....K....K.....',
            '....KPKKKKPK....',
            '...KPPPPPPPPK...',
            '..KPPPYKKYPPPK..',
            '.KPPpPPPPPPpPPK.',
            'KPPpPPPRRPPpPPPK',
            'KPPpKKKKKKKKpPPK',
            '.KPK........KPK.',
            '..K..........K..',
            '................',
            '................',
            '................',
            '................',
            '................'
        ],
        block: [
            'KKKKKKKKKKKKKKKK',
            'KCCCCCCCCCCCCCCK',
            'KCcDDDDDDDDDDcCK',
            'KCDCCCCCCCCCCDCK',
            'KCDCDDDDDDDDCDCK',
            'KCDCDDDTTDDDCDCK',
            'KCDCDDTTTTDDCDCK',
            'KCDCDTTTTTTDCDCK',
            'KCDCDDDTTDDDCDCK',
            'KCDCDDDTTDDDCDCK',
            'KCDCDDDDDDDDCDCK',
            'KCDCCCCCCCCCCDCK',
            'KCcDDDDDDDDDDcCK',
            'KccccccccccccccK',
            'KDDDDDDDDDDDDDDK',
            'KKKKKKKKKKKKKKKK'
        ],
        torch_1: [
            '.......O........',
            '......OYO.......',
            '.....OYWYO......',
            '.....OYYYO......',
            '......OYO.......',
            '.....KKKKK......',
            '.....KcccK......',
            '......KcK.......',
            '......KMK.......',
            '......KMK.......',
            '......KmK.......',
            '......KmK.......',
            '.......K........',
            '................',
            '................',
            '................'
        ],
        torch_2: [
            '......O.........',
            '.....OYO........',
            '.....OYYYO......',
            '.....OYWYO......',
            '......OYO.......',
            '.....KKKKK......',
            '.....KcccK......',
            '......KcK.......',
            '......KMK.......',
            '......KMK.......',
            '......KmK.......',
            '......KmK.......',
            '.......K........',
            '................',
            '................',
            '................'
        ],
        bow: [
            '.........KKK....',
            '.......KKMMK....',
            '......KMMmKCK...',
            '.....KMMK..KCK..',
            '....KMMK...KWCK.',
            '...KMMK...KWCK..',
            '...KMK...KWCK...',
            '..KYYK..KWCK....',
            '..KYYK.KWCK.....',
            '...KMK.KCK......',
            '...KMMKK........',
            '....KMMK........',
            '.....KMMK.......',
            '......KMMmK.....',
            '.......KKMMK....',
            '.........KKK....'
        ],
        lantern: [
            '......KKKK......',
            '.....KYYYYK.....',
            '......KyyK......',
            '....KKKKKKKK....',
            '...KYYYYYYYYK...',
            '...KyyOOOOyyK...',
            '...KyOYYYYOyK...',
            '...KyOYWWYOyK...',
            '...KyOYWWYOyK...',
            '...KyOYYYYOyK...',
            '...KyyOOOOyyK...',
            '...KYYYYYYYYK...',
            '....KyyyyyyK....',
            '....KKKKKKKK....',
            '................',
            '................'
        ],
        relic: [
            '......KKKK......',
            '.....KBBBBK.....',
            '....KBWWWWBK....',
            '...KBWWTTWWBK...',
            '..KBWTTYYTTWBK..',
            '..KBWTYYYYTWBK..',
            '.KBWTYYWWYYTWBK.',
            '.KBWTYYWWYYTWBK.',
            '..KBWTYYYYTWBK..',
            '..KBWTTYYTTWBK..',
            '...KBWWTTWWBK...',
            '....KBbbbbBK....',
            '.....KbbbbK.....',
            '......KKKK......',
            '................',
            '................'
        ]
    };

    var canvasCache = {};
    var dataUrlCache = {};

    function renderSpriteCanvas(name) {
        if (canvasCache[name]) return canvasCache[name];
        var matrix = MATRICES[name];
        if (!matrix) return null;

        var c = document.createElement('canvas');
        c.width = 16;
        c.height = 16;
        var ctx = c.getContext('2d');

        for (var y = 0; y < matrix.length; y++) {
            var row = matrix[y];
            for (var x = 0; x < row.length; x++) {
                var color = PALETTE[row[x]];
                if (color) {
                    ctx.fillStyle = color;
                    ctx.fillRect(x, y, 1, 1);
                }
            }
        }
        canvasCache[name] = c;
        return c;
    }

    function getSpriteNameForLabel(label) {
        if (label === null || label === undefined || label === '') return null;
        if (typeof label === 'number' || /^\d+$/.test(String(label).trim())) return 'relic';
        var low = String(label).toLowerCase();
        if (low.indexOf('sword') !== -1) return 'sword';
        if (low.indexOf('shield') !== -1) return 'shield';
        if (low.indexOf('potion') !== -1) return 'potion';
        if (low.indexOf('bomb') !== -1) return 'bomb';
        if (low.indexOf('hookshot') !== -1) return 'hookshot';
        if (low.indexOf('bow') !== -1) return 'bow';
        if (low.indexOf('lantern') !== -1) return 'lantern';
        if (low.indexOf('relic') !== -1) return 'relic';
        if (low.indexOf('hero') !== -1) return 'hero_idle1';
        if (low.indexOf('skeleton') !== -1) return 'skeleton';
        if (low.indexOf('bat') !== -1) return 'bat_1';
        if (low.indexOf('chest') !== -1) return 'chest_open';
        if (low.indexOf('block') !== -1) return 'block';
        if (low.indexOf('move') !== -1) return 'hero_idle1';
        return 'sword';
    }

    function getDataUrl(name) {
        if (dataUrlCache[name]) return dataUrlCache[name];
        var src = renderSpriteCanvas(name);
        if (!src) return '';
        var scaled = document.createElement('canvas');
        scaled.width = 32;
        scaled.height = 32;
        var ctx = scaled.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(src, 0, 0, 32, 32);
        var url = scaled.toDataURL('image/png');
        dataUrlCache[name] = url;
        return url;
    }

    function drawSprite(ctx, name, x, y, size) {
        var src = renderSpriteCanvas(name);
        if (!src) return;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(src, Math.round(x), Math.round(y), size, size);
        ctx.restore();
    }

    CQ.Sprites = {
        renderSpriteCanvas: renderSpriteCanvas,
        drawSprite: drawSprite,
        getDataUrl: getDataUrl,
        getSpriteNameForLabel: getSpriteNameForLabel
    };
})(window.CodeQuest);
