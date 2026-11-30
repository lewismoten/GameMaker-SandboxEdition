// Capture the Pocket firmware's level pixels on a host. Only the panel and control overlay are stubs.
#include <cstdio>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
#include "gmcore.h"
#include "screen.h"

constexpr int VIEW_W = scr::W, VIEW_H = scr::VIEW_H, BAND = 30;
static gm::World world;
static uint8_t blocks[gm::BACKBL * gm::BLOCK_BYTES], rowIdx[gm::SIZEX];
static uint16_t pal[256], band[VIEW_W * BAND];
static uint8_t frame[VIEW_H][VIEW_W][2];

static scr::Picture picture() { return {VIEW_W, VIEW_H, false, false, 0}; }
static bool sprReady = false;
static struct {
  void setColorDepth(int) {}
  void setBuffer(uint16_t*, int, int, int) {}
} spr;
static struct {
  int bandX, bandY, bandW, bandH;
  void drawControls() {}
} ov;
static struct {
  void pushImage(int x, int y, int w, int h, const uint16_t* words) {
    for (int j = 0; j < h; ++j) {
      for (int i = 0; i < w; ++i) {
        const uint16_t word = *words++;
        frame[y + j][x + i][0] = word & 255;  // The board transmits each word low byte first.
        frame[y + j][x + i][1] = word >> 8;
      }
    }
  }
} tft;

// Verbatim definitions of panel565, setPalette6 and drawRegion from the selected board source.
#include "pocketColorFirmware.inc"

int main() {
#ifdef _WIN32
  _setmode(_fileno(stdin), _O_BINARY);
  _setmode(_fileno(stdout), _O_BINARY);
#endif
  world.bbl = blocks;
  for (int i = 0; i <= gm::BACKBL; ++i) world.blkmap[i] = i;
  uint8_t palette[768] = {63, 0, 0, 0, 63, 0, 0, 0, 63};
  blocks[1] = 1;
  blocks[gm::BLEN] = 2;
  setPalette6(palette);
  drawRegion(0, 0, 3, 3);
  // The 2x2 red/green, blue/red corner enlarged to 3x3. Check the bytes in transmission order.
  const uint8_t red[] = {0xf8, 0x00}, green[] = {0x07, 0xe0}, blue[] = {0x00, 0x1f};
  const uint8_t* expected[3][3] = {{red, red, green}, {red, red, green}, {blue, blue, red}};
  for (int y = 0; y < 3; ++y) {
    for (int x = 0; x < 3; ++x) {
      const auto* want = expected[y][x];
      const auto* got = frame[y][x];
      if (memcmp(got, want, 2)) {
        fprintf(stderr, "Pocket color at (%d,%d): expected %02x %02x, got %02x %02x\n", x, y, want[0], want[1], got[0], got[1]);
        return 1;
      }
    }
  }

  uint8_t origin[2];
  if (fread(origin, sizeof origin, 1, stdin) != 1 || fread(world.map, sizeof world.map, 1, stdin) != 1 ||
      fread(palette, sizeof palette, 1, stdin) != 1 || fread(blocks, sizeof blocks, 1, stdin) != 1) return 2;
  world.mx = origin[0];
  world.my = origin[1];
  setPalette6(palette);
  drawRegion(0, 0, VIEW_W, VIEW_H);
  return fwrite(frame, sizeof frame, 1, stdout) == 1 ? 0 : 2;
}
