/* ============================================================================
   CATÁLOGO  ·  js/catalogo-inicial.js   (formato versión 2)
   ----------------------------------------------------------------------------
   Se genera SOLO cada vez que el administrador guarda en modo servidor
   (último guardado: 2026-12-08 11:09:09).
   · Con una base de datos nueva (otra computadora u hosting) se usa para llenarla.
   · Sin servidor (doble clic en index.html) es el catálogo que se muestra.
   · Las fotos que aparecen como "uploads/…" están en la carpeta uploads/.
   La forma de cada parte está explicada en js/core/modelo.js.
   ============================================================================ */
window.CATALOGO_INICIAL = {
    "version": 2,
    "sitio": {
        "nombre": "Lujoso",
        "colorPrincipal": "#d9ab3f",
        "colorFondo": "#0d2f1c",
        "lema": "Buscamos lo mejor para todos nuestros Socios 💎",
        "portada": "uploads/portada-2453b1cb.webp",
        "fondo": "",
        "fondoModo": "",
        "ajuste": "",
        "animarFondo": true
    },
    "contenido": {
        "inicio": {
            "saludo": "Flores Mexicanas seleccionadas",
            "titulo": "Flores de la mas alta calidad",
            "texto": "Variedades de distintas partes , en {listas} líneas de precio. Consulta cada flor, su origen y su precio por peso.",
            "botonPrincipal": "Ver catálogo",
            "botonSecundario": "Ver precios"
        },
        "promociones": [],
        "ventajas": [
            {
                "icono": "hoja",
                "titulo": "Cosecha reciente",
                "texto": "Grano de la última temporada. Se cuece parejo y más rápido."
            },
            {
                "icono": "lupa",
                "titulo": "Limpio a mano",
                "texto": "Sin piedras ni grano quebrado. Solo enjuagar y remojar."
            },
            {
                "icono": "caja",
                "titulo": "Empaque con fecha",
                "texto": "Cada bolsa lleva variedad, peso y fecha de empaque."
            },
            {
                "icono": "camion",
                "titulo": "Envío a todo México",
                "texto": "Entrega local el mismo día o paquetería de 2 a 5 días."
            }
        ],
        "nosotros": {
            "titulo": "Una tienda chica que escoge cogollo por cogollo",
            "parrafos": [
                "Lujoso empezó comprando directo a productores de temporal. Hoy seguimos igual: cada lote se criba, se limpia a mano y se empaca en bolsas selladas para que llegue sin humedad ni piedras.",
                "Manejamos presentaciones pequeñas para probar una variedad nueva sin comprar un costal, y tamaños grandes para la cocina de todos los días."
            ],
            "pasos": [
                {
                    "titulo": "Compra directa",
                    "texto": "Trabajamos con productores de la misma región cada temporada."
                },
                {
                    "titulo": "Cribado y limpieza",
                    "texto": "Quitamos grano quebrado, tierra y piedras antes de empacar."
                },
                {
                    "titulo": "Empaque sellado",
                    "texto": "Bolsa con cierre y fecha de empaque."
                },
                {
                    "titulo": "Entrega",
                    "texto": "Envío local o paquetería a todo México."
                }
            ]
        },
        "preguntas": [
            {
                "pregunta": "¿Por qué cada línea tiene precios distintos?",
                "respuesta": "Cada línea agrupa frijoles de calidad y producción parecida. Dentro de una línea, los frijoles que aparecen en la misma columna cuestan lo mismo; si una línea tiene varias columnas, cada columna tiene su propio precio."
            },
            {
                "pregunta": "¿Puedo comprar desde la página?",
                "respuesta": "Por ahora la página es solo un catálogo con precios. Para pedir, escríbenos por WhatsApp o correo."
            },
            {
                "pregunta": "¿Cuánto rinde cada paquete?",
                "respuesta": "El frijol casi duplica su peso al cocerse. Como referencia, 224g secos dan unas 4 porciones de frijoles de olla."
            },
            {
                "pregunta": "¿Cuánto tiempo hay que remojarlos?",
                "respuesta": "Entre 8 y 12 horas en agua fría. Los de grano chico, como el negro o la alubia, pueden cocerse sin remojo en olla exprés."
            },
            {
                "pregunta": "¿Cuánto duran guardados?",
                "respuesta": "Hasta 12 meses en un frasco cerrado, en lugar fresco y seco. Mientras más reciente, más rápido se cuecen."
            }
        ],
        "contacto": {
            "titulo": "¿Te interesa algún frijol?",
            "mensaje": "Escríbenos y te decimos disponibilidad y tiempos de entrega.",
            "whatsapp": "55 0000 0000",
            "correo": "pedidos@lujoso.mx",
            "horario": "Lunes a sábado, 9:00 a 19:00",
            "direccion": ""
        },
        "avisoPrecios": "Precios en pesos mexicanos (MXN), IVA incluido.",
        "pie": "© 2026 Lujoso · Frijol mexicano seleccionado"
    },
    "categorias": [
        {
            "id": "frijoles",
            "nombre": "Flores",
            "descripcion": "Flores mexicano y extranjeras seleccionado, por línea de precio. Consulta el origen y el precio por peso de cada variedad.",
            "imagen": "uploads/frijoles-d2e1afdd.webp",
            "icono": "grano",
            "activa": true,
            "orden": 0,
            "respaldo": "grano",
            "etiquetaLista": "Línea",
            "info": "",
            "atributos": [
                {
                    "id": "origen",
                    "nombre": "Origen",
                    "tipo": "texto",
                    "filtro": false,
                    "tarjeta": true
                },
                {
                    "id": "tamano",
                    "nombre": "Tamaño",
                    "tipo": "opcion",
                    "filtro": true,
                    "tarjeta": false,
                    "opciones": [
                        "Chico",
                        "Mediano",
                        "Grande"
                    ]
                },
                {
                    "id": "coccion",
                    "nombre": "Cocción",
                    "tipo": "texto",
                    "filtro": false,
                    "tarjeta": false
                },
                {
                    "id": "uso",
                    "nombre": "Ideal para",
                    "tipo": "texto",
                    "filtro": false,
                    "tarjeta": false
                }
            ]
        },
        {
            "id": "comestibles",
            "nombre": "Comestibles",
            "descripcion": "Comestibles",
            "imagen": "",
            "icono": "hoja",
            "activa": true,
            "orden": 1,
            "respaldo": "inicial",
            "etiquetaLista": "Lista",
            "info": "",
            "atributos": []
        }
    ],
    "listas": [
        {
            "id": "ex",
            "categoria": "frijoles",
            "nombre": "Exterior",
            "etiqueta": "Uso diario",
            "descripcion": "Tres frijoles de cocina diaria, los tres al mismo precio.",
            "unidad": "g",
            "orden": 0,
            "presentaciones": [
                {
                    "id": "14",
                    "cantidad": 14,
                    "nombre": ""
                },
                {
                    "id": "28",
                    "cantidad": 28,
                    "nombre": ""
                },
                {
                    "id": "112",
                    "cantidad": 112,
                    "nombre": ""
                },
                {
                    "id": "224",
                    "cantidad": 224,
                    "nombre": ""
                }
            ],
            "grupos": [
                {
                    "id": "ex-a",
                    "nombre": "",
                    "precios": {
                        "14": 350,
                        "28": 550,
                        "112": 1700,
                        "224": 2950
                    }
                }
            ]
        },
        {
            "id": "plus",
            "categoria": "frijoles",
            "nombre": "Exterior Premium",
            "etiqueta": "Grano fino",
            "descripcion": "Seis variedades en tres pares. Cada par comparte precio.",
            "unidad": "g",
            "orden": 1,
            "presentaciones": [
                {
                    "id": "14",
                    "cantidad": 14,
                    "nombre": ""
                },
                {
                    "id": "28",
                    "cantidad": 28,
                    "nombre": ""
                },
                {
                    "id": "112",
                    "cantidad": 112,
                    "nombre": ""
                },
                {
                    "id": "224",
                    "cantidad": 224,
                    "nombre": ""
                }
            ],
            "grupos": [
                {
                    "id": "plus-a",
                    "nombre": "",
                    "precios": {
                        "14": 350,
                        "28": 550,
                        "112": 1700,
                        "224": 2950
                    }
                },
                {
                    "id": "plus-b",
                    "nombre": "",
                    "precios": {
                        "14": 400,
                        "28": 600,
                        "112": 1800,
                        "224": 3250
                    }
                },
                {
                    "id": "plus-c",
                    "nombre": "",
                    "precios": {
                        "14": 420,
                        "28": 620,
                        "112": 1850,
                        "224": 3350
                    }
                },
                {
                    "id": "g-krj57v",
                    "nombre": "",
                    "precios": {
                        "14": 420,
                        "28": 620,
                        "112": 1850,
                        "224": 3350
                    }
                }
            ]
        },
        {
            "id": "gourmet",
            "categoria": "frijoles",
            "nombre": "Invernadero",
            "etiqueta": "Especialidad",
            "descripcion": "Dos variedades al mismo precio y una de producción más corta.",
            "unidad": "g",
            "orden": 2,
            "presentaciones": [
                {
                    "id": "14",
                    "cantidad": 14,
                    "nombre": ""
                },
                {
                    "id": "28",
                    "cantidad": 28,
                    "nombre": ""
                },
                {
                    "id": "112",
                    "cantidad": 112,
                    "nombre": ""
                },
                {
                    "id": "224",
                    "cantidad": 224,
                    "nombre": ""
                }
            ],
            "grupos": [
                {
                    "id": "gourmet-a",
                    "nombre": "",
                    "precios": {
                        "14": 450,
                        "28": 650,
                        "112": 1900,
                        "224": 3450
                    }
                },
                {
                    "id": "gourmet-b",
                    "nombre": "",
                    "precios": {
                        "14": 500,
                        "28": 720,
                        "112": 2100,
                        "224": 3800
                    }
                }
            ]
        },
        {
            "id": "unica",
            "categoria": "frijoles",
            "nombre": "Inv PREMIUN",
            "etiqueta": "Criollo",
            "descripcion": "Una sola variedad de temporada.",
            "unidad": "g",
            "orden": 3,
            "presentaciones": [
                {
                    "id": "14",
                    "cantidad": 14,
                    "nombre": ""
                },
                {
                    "id": "28",
                    "cantidad": 28,
                    "nombre": ""
                },
                {
                    "id": "112",
                    "cantidad": 112,
                    "nombre": ""
                },
                {
                    "id": "224",
                    "cantidad": 224,
                    "nombre": ""
                }
            ],
            "grupos": [
                {
                    "id": "unica-a",
                    "nombre": "",
                    "precios": {
                        "14": 550,
                        "28": 800,
                        "112": 2300,
                        "224": 4200
                    }
                }
            ]
        },
        {
            "id": "duo",
            "categoria": "frijoles",
            "nombre": "Indoor MX",
            "etiqueta": "De rancho",
            "descripcion": "Dos frijoles de rancho, cada uno con su precio.",
            "unidad": "g",
            "orden": 4,
            "presentaciones": [
                {
                    "id": "14",
                    "cantidad": 14,
                    "nombre": ""
                },
                {
                    "id": "28",
                    "cantidad": 28,
                    "nombre": ""
                },
                {
                    "id": "112",
                    "cantidad": 112,
                    "nombre": ""
                },
                {
                    "id": "224",
                    "cantidad": 224,
                    "nombre": ""
                }
            ],
            "grupos": [
                {
                    "id": "duo-a",
                    "nombre": "",
                    "precios": {
                        "14": 480,
                        "28": 690,
                        "112": 2000,
                        "224": 3600
                    }
                },
                {
                    "id": "duo-b",
                    "nombre": "",
                    "precios": {
                        "14": 520,
                        "28": 750,
                        "112": 2200,
                        "224": 3950
                    }
                }
            ]
        },
        {
            "id": "linea-gkyp6f",
            "categoria": "frijoles",
            "nombre": "Indoor EUU",
            "etiqueta": "",
            "descripcion": "",
            "unidad": "g",
            "orden": 5,
            "presentaciones": [
                {
                    "id": "14",
                    "cantidad": 14,
                    "nombre": ""
                },
                {
                    "id": "28",
                    "cantidad": 28,
                    "nombre": ""
                },
                {
                    "id": "112",
                    "cantidad": 112,
                    "nombre": ""
                },
                {
                    "id": "224",
                    "cantidad": 224,
                    "nombre": ""
                }
            ],
            "grupos": [
                {
                    "id": "g-i2tarj",
                    "nombre": "",
                    "precios": {
                        "14": 350,
                        "28": 500,
                        "112": 1000,
                        "224": 2300
                    }
                }
            ]
        }
    ],
    "productos": [
        {
            "id": "sabritas-holy",
            "categoria": "comestibles",
            "nombre": "Sabritas holy",
            "descripcion": "sabritas holy",
            "imagen": "",
            "galeria": [],
            "orden": 16,
            "activo": true,
            "destacado": false,
            "disponible": true,
            "lista": "",
            "grupo": "",
            "variantes": [
                {
                    "id": "v-813f3h",
                    "nombre": "1 pz",
                    "precio": 400,
                    "existencia": null
                }
            ],
            "atributos": {},
            "extras": [],
            "dibujo": null
        },
        {
            "id": "secret-mountain",
            "categoria": "frijoles",
            "nombre": "Secret Mountain",
            "descripcion": "Hierba que calma los nervios",
            "imagen": "uploads/producto-9f08dec7.webp",
            "galeria": [
                "uploads/producto-06a1dfa5.webp"
            ],
            "orden": 17,
            "activo": true,
            "destacado": false,
            "disponible": true,
            "lista": "ex",
            "grupo": "ex-a",
            "variantes": [],
            "atributos": {
                "origen": "Mexico",
                "tamano": "Mediano"
            },
            "extras": [],
            "dibujo": {
                "pat": "liso",
                "c1": "#b98a55",
                "c2": "#e2c08e",
                "c3": "#4a2a16"
            }
        },
        {
            "id": "fiireball",
            "categoria": "frijoles",
            "nombre": "Fiireball",
            "descripcion": "Te hace creerte un mago de fuego",
            "imagen": "uploads/producto-c0b49ad5.webp",
            "galeria": [
                "uploads/producto-4574d244.webp"
            ],
            "orden": 18,
            "activo": true,
            "destacado": false,
            "disponible": true,
            "lista": "plus",
            "grupo": "plus-a",
            "variantes": [],
            "atributos": {
                "origen": "Mexico"
            },
            "extras": [],
            "dibujo": {
                "pat": "liso",
                "c1": "#b98a55",
                "c2": "#e2c08e",
                "c3": "#4a2a16"
            }
        },
        {
            "id": "hellstar",
            "categoria": "frijoles",
            "nombre": "Hellstar",
            "descripcion": "Te hace ver estrellitas",
            "imagen": "uploads/producto-a391031c.webp",
            "galeria": [
                "uploads/producto-e7f1d357.webp"
            ],
            "orden": 19,
            "activo": true,
            "destacado": false,
            "disponible": true,
            "lista": "plus",
            "grupo": "plus-b",
            "variantes": [],
            "atributos": {
                "origen": "Mexico"
            },
            "extras": [],
            "dibujo": {
                "pat": "liso",
                "c1": "#b98a55",
                "c2": "#e2c08e",
                "c3": "#4a2a16"
            }
        },
        {
            "id": "cali",
            "categoria": "frijoles",
            "nombre": "Cali",
            "descripcion": "Te hace ver al tio lujoso",
            "imagen": "uploads/producto-628868f0.webp",
            "galeria": [
                "uploads/producto-6f8c91db.webp"
            ],
            "orden": 20,
            "activo": true,
            "destacado": false,
            "disponible": true,
            "lista": "gourmet",
            "grupo": "gourmet-b",
            "variantes": [],
            "atributos": {
                "origen": "Mexico"
            },
            "extras": [],
            "dibujo": {
                "pat": "liso",
                "c1": "#b98a55",
                "c2": "#e2c08e",
                "c3": "#4a2a16"
            }
        }
    ]
};
