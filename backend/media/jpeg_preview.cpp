#include <algorithm>
#include <charconv>
#include <fstream>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string_view>
#include <vector>

#include <turbojpeg.h>

namespace {
constexpr std::streamoff max_input_bytes = 24 * 1024 * 1024;
constexpr long long max_input_pixels = 64'000'000;

void make_preview(const char* source, const char* destination, int max_edge) {
    std::ifstream input(source, std::ios::binary | std::ios::ate);
    const auto size = input.tellg();
    if (size <= 0 || size > max_input_bytes) throw std::runtime_error("Invalid JPEG input size");
    std::vector<unsigned char> jpeg(static_cast<std::size_t>(size));
    input.seekg(0);
    if (!input.read(reinterpret_cast<char*>(jpeg.data()), size)) throw std::runtime_error("Could not read JPEG");

    const std::unique_ptr<void, decltype(&tjDestroy)> decoder(tjInitDecompress(), tjDestroy);
    const std::unique_ptr<void, decltype(&tjDestroy)> encoder(tjInitCompress(), tjDestroy);
    if (!decoder || !encoder) throw std::runtime_error("Could not initialize JPEG codec");

    int width, height, subsampling, colorspace;
    if (tjDecompressHeader3(decoder.get(), jpeg.data(), jpeg.size(), &width, &height, &subsampling, &colorspace) != 0 ||
        width <= 0 || height <= 0 || static_cast<long long>(width) * height > max_input_pixels) {
        throw std::runtime_error("Invalid or oversized JPEG");
    }

    int count;
    const auto* scales = tjGetScalingFactors(&count);
    int target_width = 0;
    int target_height = 0;
    for (int i = 0; i < count; ++i) {
        if (scales[i].num > scales[i].denom) continue;
        const int scaled_width = TJSCALED(width, scales[i]);
        const int scaled_height = TJSCALED(height, scales[i]);
        const int edge = std::max(scaled_width, scaled_height);
        if (edge <= max_edge && edge > std::max(target_width, target_height)) {
            target_width = scaled_width;
            target_height = scaled_height;
        }
    }
    if (!target_width) throw std::runtime_error("JPEG cannot be scaled to this size");
    std::vector<unsigned char> pixels(static_cast<std::size_t>(target_width) * target_height * 3);
    if (tjDecompress2(decoder.get(), jpeg.data(), jpeg.size(), pixels.data(),
                      target_width, 0, target_height, TJPF_RGB, TJFLAG_STOPONWARNING) != 0) {
        throw std::runtime_error("Could not decode JPEG");
    }

    unsigned char* compressed = nullptr;
    unsigned long compressed_size = 0;
    const int result = tjCompress2(encoder.get(), pixels.data(), target_width, 0, target_height,
                                   TJPF_RGB, &compressed, &compressed_size, TJSAMP_420, 82, 0);
    const std::unique_ptr<unsigned char, decltype(&tjFree)> output_bytes(compressed, tjFree);
    if (result != 0) throw std::runtime_error("Could not encode preview");
    std::ofstream output(destination, std::ios::binary);
    output.write(reinterpret_cast<const char*>(output_bytes.get()), compressed_size);
    output.close();
    if (!output) throw std::runtime_error("Could not write preview");
}
}

int main(int argc, char** argv) {
    if (argc != 4) {
        std::cerr << "Usage: sporty-jpeg-preview input.jpg output.jpg max-edge\n";
        return 2;
    }
    try {
        const std::string_view edge_arg(argv[3]);
        int edge = 0;
        const auto [end, error] = std::from_chars(edge_arg.begin(), edge_arg.end(), edge);
        if (error != std::errc{} || end != edge_arg.end() || edge < 64 || edge > 2048) {
            throw std::runtime_error("Max edge must be between 64 and 2048");
        }
        make_preview(argv[1], argv[2], edge);
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
