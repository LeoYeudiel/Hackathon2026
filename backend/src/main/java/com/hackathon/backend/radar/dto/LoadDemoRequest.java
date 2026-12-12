package com.hackathon.backend.radar.dto;

import com.hackathon.backend.radar.model.DataSourceType;
import java.util.List;

public record LoadDemoRequest(List<DataSourceType> sources) {
}
