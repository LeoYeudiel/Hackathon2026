package com.hackathon.backend.finance.repository;

import com.hackathon.backend.finance.entity.CloudBudgetConfigEntity;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CloudBudgetConfigRepository extends JpaRepository<CloudBudgetConfigEntity, Long> {

    Optional<CloudBudgetConfigEntity> findByWorkspaceId(String workspaceId);
}
