package com.hackathon.backend.finance.repository;

import com.hackathon.backend.finance.entity.CloudSpendItemEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CloudSpendItemRepository extends JpaRepository<CloudSpendItemEntity, Long> {

    List<CloudSpendItemEntity> findByWorkspaceIdOrderByIdDesc(String workspaceId);

    boolean existsByWorkspaceId(String workspaceId);

    Optional<CloudSpendItemEntity> findByIdAndWorkspaceId(Long id, String workspaceId);
}
