package com.mcosta.dailytrio.core.avatar

enum class FaceShape { ROUND, SQUARE, OVAL }
enum class Eyes { DOTS, HAPPY, WIDE, SLEEPY }
enum class Mouth { SMILE, GRIN, FLAT, OPEN }
enum class Extra { NONE, GLASSES, HAT, BLUSH }

/** A built-in avatar, drawn by the app from this spec. Colours are 0xAARRGGBB. The website ports this table later. */
data class AvatarSpec(
    val id: Int,
    val background: Long,
    val face: Long,
    val shape: FaceShape,
    val eyes: Eyes,
    val mouth: Mouth,
    val extra: Extra,
)

private fun a(id: Int, background: Long, face: Long, shape: FaceShape, eyes: Eyes, mouth: Mouth, extra: Extra) =
    AvatarSpec(id, background, face, shape, eyes, mouth, extra)

/** Ids 1..24, all different. */
val BUILTIN_AVATARS: List<AvatarSpec> = listOf(
    a(1, 0xFFFFB4A2, 0xFFFFE0C2, FaceShape.ROUND, Eyes.DOTS, Mouth.SMILE, Extra.NONE),
    a(2, 0xFFB5E48C, 0xFFFFD6A5, FaceShape.SQUARE, Eyes.HAPPY, Mouth.GRIN, Extra.NONE),
    a(3, 0xFF99D9EA, 0xFFF4C7A1, FaceShape.OVAL, Eyes.WIDE, Mouth.OPEN, Extra.NONE),
    a(4, 0xFFCDB4DB, 0xFFFFE0C2, FaceShape.ROUND, Eyes.SLEEPY, Mouth.FLAT, Extra.NONE),
    a(5, 0xFFFFD166, 0xFFE9B98F, FaceShape.SQUARE, Eyes.DOTS, Mouth.GRIN, Extra.GLASSES),
    a(6, 0xFF8ECAE6, 0xFFFFD6A5, FaceShape.OVAL, Eyes.HAPPY, Mouth.SMILE, Extra.HAT),
    a(7, 0xFFF4A6C0, 0xFFF4C7A1, FaceShape.ROUND, Eyes.WIDE, Mouth.SMILE, Extra.BLUSH),
    a(8, 0xFFA8DADC, 0xFFE9B98F, FaceShape.SQUARE, Eyes.SLEEPY, Mouth.OPEN, Extra.NONE),
    a(9, 0xFFFFC8A2, 0xFFC68B59, FaceShape.OVAL, Eyes.DOTS, Mouth.SMILE, Extra.GLASSES),
    a(10, 0xFFD4E09B, 0xFFFFE0C2, FaceShape.ROUND, Eyes.HAPPY, Mouth.FLAT, Extra.HAT),
    a(11, 0xFFBDB2FF, 0xFFC68B59, FaceShape.SQUARE, Eyes.WIDE, Mouth.GRIN, Extra.BLUSH),
    a(12, 0xFFFFADAD, 0xFFF4C7A1, FaceShape.OVAL, Eyes.SLEEPY, Mouth.SMILE, Extra.NONE),
    a(13, 0xFF90DBF4, 0xFF8D5524, FaceShape.ROUND, Eyes.DOTS, Mouth.GRIN, Extra.NONE),
    a(14, 0xFFFDE4CF, 0xFFE9B98F, FaceShape.SQUARE, Eyes.HAPPY, Mouth.OPEN, Extra.GLASSES),
    a(15, 0xFFCFBAF0, 0xFF8D5524, FaceShape.OVAL, Eyes.WIDE, Mouth.FLAT, Extra.HAT),
    a(16, 0xFFB9FBC0, 0xFFC68B59, FaceShape.ROUND, Eyes.SLEEPY, Mouth.SMILE, Extra.BLUSH),
    a(17, 0xFFFFCFD2, 0xFF8D5524, FaceShape.SQUARE, Eyes.DOTS, Mouth.SMILE, Extra.NONE),
    a(18, 0xFFF1C0E8, 0xFFFFD6A5, FaceShape.OVAL, Eyes.HAPPY, Mouth.GRIN, Extra.GLASSES),
    a(19, 0xFFFBF8CC, 0xFFF4C7A1, FaceShape.ROUND, Eyes.WIDE, Mouth.OPEN, Extra.HAT),
    a(20, 0xFF98F5E1, 0xFFE9B98F, FaceShape.SQUARE, Eyes.SLEEPY, Mouth.GRIN, Extra.BLUSH),
    a(21, 0xFFFFB5A7, 0xFFFFE0C2, FaceShape.OVAL, Eyes.DOTS, Mouth.OPEN, Extra.HAT),
    a(22, 0xFFA0C4FF, 0xFF8D5524, FaceShape.ROUND, Eyes.HAPPY, Mouth.SMILE, Extra.GLASSES),
    a(23, 0xFFFDFFB6, 0xFFC68B59, FaceShape.SQUARE, Eyes.WIDE, Mouth.SMILE, Extra.NONE),
    a(24, 0xFFCAFFBF, 0xFFFFD6A5, FaceShape.OVAL, Eyes.SLEEPY, Mouth.FLAT, Extra.BLUSH),
)

/**
 * Public URL, relative to the project URL, of a stored avatar. [path] is the bucket path (`<uid>/avatar.jpg`);
 * [version] (epoch seconds of `photo_set_at`) is added as `?v=` like the board does, so a replaced photo gets a new address.
 */
fun avatarPublicPath(path: String, version: Long? = null): String =
    "/storage/v1/object/public/avatars/" + path.trimStart('/') + (version?.let { "?v=$it" } ?: "")

/** Joins the project URL and a relative storage path with exactly one slash between them. */
fun photoUrl(base: String, relative: String): String = base.trimEnd('/') + "/" + relative.trimStart('/')
