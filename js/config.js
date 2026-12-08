/* ============================================================================
   CONFIGURACIÓN DE IMÁGENES  ·  js/config.js
   ----------------------------------------------------------------------------
   Lo más fácil es subir las fotos desde el Panel de administración (se guardan
   solas en uploads/). Este archivo sirve si prefieres poner fotos "a mano".

   CÓMO PONER UNA IMAGEN A MANO
   1. Copia tu archivo a img/ (por ejemplo img/productos/martillo.jpg).
   2. Escribe aquí la ruta entre comillas junto al id del producto:
        "martillo-truper": "img/productos/martillo.jpg",
      El id de cada producto aparece en el panel al editarlo (y en la dirección
      de su página: producto.html?id=martillo-truper).
   3. Guarda y recarga la página.

   REGLAS
   · Formatos: .jpg, .jpeg, .png, .webp o .gif
   · La ruta es relativa a index.html y distingue mayúsculas.
   · "" (vacío) = sin foto (se muestra el dibujo o la inicial del producto).
   · Una foto subida desde el panel tiene prioridad sobre lo que pongas aquí.
     Los ajustes (zoom, mover, girar) del panel sí se aplican a estas fotos.
   ============================================================================ */

window.IMAGENES = {

  /* Fondo de toda la página (se puede cambiar en Panel → Apariencia) */
  fondo: "img/fondo.png",

  /* "mosaico" = la imagen se repite como azulejo · "cubrir" = una sola imagen grande */
  fondoModo: "mosaico",

  /* Imagen grande de la portada (círculo del inicio). Ej.: "img/portada/tienda.jpg" */
  portada: "",

  /* Encaje general de las fotos: "cover" = llenan el recuadro · "contain" = foto completa */
  ajuste: "cover",

  /* Una foto por producto.  "id-del-producto": "ruta" */
  productos: {
  },

  /* Nombre anterior de la lista de fotos (sigue funcionando). id: "ruta" */
  frijoles: {
    negro:     "",   // Negro Jamapa
    pinto:     "",   // Pinto
    bayo:      "",   // Bayo
    peruano:   "",   // Peruano
    canario:   "",   // Canario
    flormayo:  "",   // Flor de mayo
    florjunio: "",   // Flor de junio
    alubia:    "",   // Alubia blanca
    mayocoba:  "",   // Mayocoba
    azufrado:  "",   // Azufrado
    morado:    "",   // Morado
    ojocabra:  "",   // Ojo de cabra
    ayocote:   "",   // Ayocote morado
    vaquita:   "",   // Vaquita
    cacahuate: ""    // Cacahuate
  }
};
