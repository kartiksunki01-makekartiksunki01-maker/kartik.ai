package com.raceorrise.app;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PathMeasure;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.view.View;
import java.util.Random;

/** Animated opening screen: gold sparks rise, the chevrons draw themselves, the name lifts in. */
final class SplashView extends View {
    private static final String NAME = "Race or Rise";
    private final long start = SystemClock.uptimeMillis();
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float[][] sparks = new float[46][4];
    private final Path path = new Path();
    private final Path part = new Path();

    SplashView(Context context) {
        super(context);
        Random random = new Random(7);
        for (float[] s : sparks) {
            for (int i = 0; i < s.length; i++) s[i] = random.nextFloat();
        }
        setClickable(true);
    }

    private static float ease(float x) {
        x = Math.max(0f, Math.min(1f, x));
        float inv = 1f - x;
        return 1f - inv * inv * inv;
    }

    @Override
    protected void onDraw(Canvas canvas) {
        float t = (SystemClock.uptimeMillis() - start) / 1000f;
        float w = getWidth(), h = getHeight();
        float u = Math.min(w, h);
        canvas.drawColor(0xFF060A15);

        paint.setShader(null);
        paint.setStyle(Paint.Style.FILL);
        for (float[] s : sparks) {
            float speed = 0.05f + s[2] * 0.16f;
            float y = (s[1] - t * speed) % 1f;
            if (y < 0) y += 1f;
            paint.setColor(s[3] > 0.82f ? 0xFF2F6BFF : 0xFFDCBD72);
            paint.setAlpha((int) (40 + 150 * y * ease(t)));
            canvas.drawCircle(s[0] * w, y * h, u * (0.002f + s[3] * 0.004f), paint);
        }

        float cx = w / 2f, cy = h / 2f - u * 0.08f;
        paint.setAlpha(255);
        paint.setShader(new LinearGradient(0, cy + u * 0.16f, 0, cy - u * 0.14f,
                0xFFA8802E, 0xFFF7DB8C, Shader.TileMode.CLAMP));
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(u * 0.038f);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
        for (int i = 0; i < 2; i++) {
            float drawn = ease((t - 0.15f - i * 0.25f) / 0.7f);
            if (drawn <= 0f) continue;
            float base = cy + (i == 0 ? u * 0.11f : u * 0.02f);
            path.reset();
            path.moveTo(cx - u * 0.11f, base);
            path.lineTo(cx, base - u * 0.1f);
            path.lineTo(cx + u * 0.11f, base);
            PathMeasure measure = new PathMeasure(path, false);
            part.reset();
            measure.getSegment(0, measure.getLength() * drawn, part, true);
            canvas.drawPath(part, paint);
        }

        paint.setShader(null);
        paint.setStyle(Paint.Style.FILL);
        float spark = ease((t - 0.85f) / 0.5f);
        paint.setColor(0xFF2F6BFF);
        paint.setAlpha((int) (255 * spark));
        float pulse = 1f + 0.18f * (float) Math.sin(t * 6f);
        canvas.drawCircle(cx, cy - u * 0.135f - (1f - spark) * u * 0.08f, u * 0.015f * pulse, paint);

        paint.setTypeface(Typeface.create("serif", Typeface.BOLD));
        paint.setTextSize(u * 0.085f);
        paint.setTextAlign(Paint.Align.LEFT);
        float x = cx - paint.measureText(NAME) / 2f;
        float line = cy + u * 0.3f;
        for (int i = 0; i < NAME.length(); i++) {
            String letter = NAME.substring(i, i + 1);
            float in = ease((t - 0.7f - i * 0.055f) / 0.45f);
            paint.setColor(0xFFEDE8DA);
            paint.setAlpha((int) (255 * in));
            canvas.drawText(letter, x, line + (1f - in) * u * 0.05f, paint);
            x += paint.measureText(letter);
        }

        postInvalidateOnAnimation();
    }
}
