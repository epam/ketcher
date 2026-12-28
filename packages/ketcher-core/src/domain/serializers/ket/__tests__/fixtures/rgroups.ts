// R-group structure used by the macromolecules R-group tests: a root fragment
// with four R-group atoms and three R-groups with two, two and three members
export const rgroups = `{
    "ket_version": "2.0.0",
    "root": {
        "nodes": [
            {
                "$ref": "rg1"
            },
            {
                "$ref": "rg2"
            },
            {
                "$ref": "rg3"
            },
            {
                "$ref": "mol0"
            }
        ],
        "connections": [],
        "templates": []
    },
    "rg1": {
        "rlogic": {
            "number": 1,
            "range": "1"
        },
        "type": "rgroup",
        "atoms": [
            {
                "label": "C",
                "location": [
                    -3.6375,
                    -10.6466,
                    0
                ],
                "attachmentPoints": 1
            },
            {
                "label": "Br",
                "location": [
                    -2.7715,
                    -11.1466,
                    0
                ]
            },
            {
                "label": "O",
                "location": [
                    -3.6375,
                    -9.6466,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    -0.5966,
                    -10.1949,
                    0
                ],
                "attachmentPoints": 1
            },
            {
                "label": "C",
                "location": [
                    0.2694,
                    -10.6949,
                    0
                ]
            },
            {
                "label": "F",
                "location": [
                    0.9939,
                    -9.98,
                    0
                ]
            },
            {
                "label": "F",
                "location": [
                    0.0194,
                    -11.6983,
                    0
                ]
            },
            {
                "label": "F",
                "location": [
                    1.0862,
                    -11.1766,
                    0
                ]
            },
            {
                "label": "O",
                "location": [
                    -0.5966,
                    -9.1948,
                    0
                ]
            }
        ],
        "bonds": [
            {
                "type": 1,
                "atoms": [
                    0,
                    1
                ]
            },
            {
                "type": 2,
                "atoms": [
                    0,
                    2
                ]
            },
            {
                "type": 1,
                "atoms": [
                    3,
                    4
                ]
            },
            {
                "type": 1,
                "atoms": [
                    4,
                    5
                ]
            },
            {
                "type": 1,
                "atoms": [
                    4,
                    6
                ]
            },
            {
                "type": 1,
                "atoms": [
                    4,
                    7
                ]
            },
            {
                "type": 2,
                "atoms": [
                    3,
                    8
                ]
            }
        ]
    },
    "rg2": {
        "rlogic": {
            "number": 2,
            "range": ">0",
            "ifthen": 3
        },
        "type": "rgroup",
        "atoms": [
            {
                "label": "C",
                "location": [
                    7.4705,
                    -10.3679,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    8.3365,
                    -9.8679,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    6.6045,
                    -9.8679,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    7.4705,
                    -11.3679,
                    0
                ],
                "attachmentPoints": 3
            },
            {
                "label": "S",
                "location": [
                    10.4785,
                    -10.5179,
                    0
                ],
                "attachmentPoints": 3
            }
        ],
        "bonds": [
            {
                "type": 1,
                "atoms": [
                    0,
                    1
                ]
            },
            {
                "type": 1,
                "atoms": [
                    0,
                    2
                ]
            },
            {
                "type": 1,
                "atoms": [
                    0,
                    3
                ]
            }
        ]
    },
    "rg3": {
        "rlogic": {
            "number": 3,
            "range": ">0",
            "resth": true
        },
        "type": "rgroup",
        "atoms": [
            {
                "label": "C",
                "location": [
                    8.0535,
                    -13.7929,
                    0
                ],
                "attachmentPoints": 1
            },
            {
                "label": "C",
                "location": [
                    8.9195,
                    -14.2929,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    8.9195,
                    -15.2929,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    8.0535,
                    -15.7929,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    7.1875,
                    -15.2929,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    7.1875,
                    -14.2929,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    11.5535,
                    -14.1172,
                    0
                ],
                "attachmentPoints": 1
            },
            {
                "label": "C",
                "location": [
                    12.3625,
                    -14.705,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    12.0535,
                    -15.6561,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    11.0535,
                    -15.6561,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    10.7445,
                    -14.705,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    14.1285,
                    -15.2815,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    15.1285,
                    -15.2815,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    14.6285,
                    -14.4155,
                    0
                ],
                "attachmentPoints": 1
            }
        ],
        "bonds": [
            {
                "type": 1,
                "atoms": [
                    0,
                    1
                ]
            },
            {
                "type": 2,
                "atoms": [
                    1,
                    2
                ]
            },
            {
                "type": 1,
                "atoms": [
                    2,
                    3
                ]
            },
            {
                "type": 2,
                "atoms": [
                    3,
                    4
                ]
            },
            {
                "type": 1,
                "atoms": [
                    4,
                    5
                ]
            },
            {
                "type": 2,
                "atoms": [
                    5,
                    0
                ]
            },
            {
                "type": 1,
                "atoms": [
                    6,
                    7
                ]
            },
            {
                "type": 2,
                "atoms": [
                    7,
                    8
                ]
            },
            {
                "type": 1,
                "atoms": [
                    8,
                    9
                ]
            },
            {
                "type": 2,
                "atoms": [
                    9,
                    10
                ]
            },
            {
                "type": 1,
                "atoms": [
                    10,
                    6
                ]
            },
            {
                "type": 1,
                "atoms": [
                    11,
                    12
                ]
            },
            {
                "type": 1,
                "atoms": [
                    12,
                    13
                ]
            },
            {
                "type": 1,
                "atoms": [
                    11,
                    13
                ]
            }
        ]
    },
    "mol0": {
        "type": "molecule",
        "atoms": [
            {
                "type": "rg-label",
                "location": [
                    -3.4608,
                    -4.5124,
                    0
                ],
                "$refs": [
                    "rg-2"
                ]
            },
            {
                "label": "C",
                "location": [
                    -2.5948,
                    -4.0124,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    -1.7288,
                    -4.5124,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    -0.8628,
                    -4.0124,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    0.0032,
                    -4.5124,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    0.8692,
                    -4.0124,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    1.7352,
                    -4.5124,
                    0
                ]
            },
            {
                "type": "rg-label",
                "location": [
                    2.6012,
                    -4.0124,
                    0
                ],
                "$refs": [
                    "rg-1"
                ]
            },
            {
                "label": "C",
                "location": [
                    -0.8628,
                    -3.0124,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    -1.6718,
                    -2.4246,
                    0
                ]
            },
            {
                "type": "rg-label",
                "location": [
                    -1.3628,
                    -1.4735,
                    0
                ],
                "$refs": [
                    "rg-3"
                ]
            },
            {
                "label": "C",
                "location": [
                    -0.3628,
                    -1.4735,
                    0
                ]
            },
            {
                "label": "C",
                "location": [
                    -0.0538,
                    -2.4246,
                    0
                ]
            },
            {
                "type": "rg-label",
                "location": [
                    -2.8536,
                    -3.0465,
                    0
                ],
                "$refs": [
                    "rg-1"
                ]
            }
        ],
        "bonds": [
            {
                "type": 1,
                "atoms": [
                    0,
                    1
                ]
            },
            {
                "type": 1,
                "atoms": [
                    1,
                    2
                ]
            },
            {
                "type": 1,
                "atoms": [
                    2,
                    3
                ]
            },
            {
                "type": 1,
                "atoms": [
                    3,
                    4
                ]
            },
            {
                "type": 1,
                "atoms": [
                    4,
                    5
                ]
            },
            {
                "type": 1,
                "atoms": [
                    5,
                    6
                ]
            },
            {
                "type": 1,
                "atoms": [
                    6,
                    7
                ]
            },
            {
                "type": 1,
                "atoms": [
                    3,
                    8
                ]
            },
            {
                "type": 1,
                "atoms": [
                    8,
                    9
                ]
            },
            {
                "type": 1,
                "atoms": [
                    9,
                    10
                ]
            },
            {
                "type": 1,
                "atoms": [
                    10,
                    11
                ]
            },
            {
                "type": 1,
                "atoms": [
                    11,
                    12
                ]
            },
            {
                "type": 1,
                "atoms": [
                    12,
                    8
                ]
            },
            {
                "type": 1,
                "atoms": [
                    1,
                    13
                ]
            }
        ]
    }
}`;
